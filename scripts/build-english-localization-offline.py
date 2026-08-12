"""Build ValueGrid's complete English language pack with a local Argos model.

The generated JSON is a static runtime asset: the application never calls an
online translation service.  Run this script from the repository root after
installing the zh -> en Argos package in the packaging development environment.
"""

from __future__ import annotations

import json
import os
import re
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

from argostranslate import translate


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUTPUT = DATA / "i18n-en-codex.json"
PARTIAL = DATA / "i18n-en-codex.json.partial"
SOURCE_FILES = (
    "archetypes-codex.json",
    "playbooks-codex.json",
    "diagnostic-rules-codex.json",
    "industry-nodes-codex.json",
    "model-manifest-codex.json",
    "model-review-codex.json",
)
SOURCE_CODE_FILES = ("src/index.html", "src/app.js", "src/i18n.js")
CHINESE = re.compile(r"[\u3400-\u9fff]")

ARCHETYPE_NAMES = {
    "stable": "Stable Operating Company",
    "brand": "Branded Consumer",
    "retail": "Retail & Store Network",
    "saas": "SaaS Subscription",
    "platform": "Marketplace Platform",
    "media": "Advertising, Content & Gaming",
    "semiconductor": "Semiconductors",
    "hardware": "Electronic Hardware",
    "cyclical": "Cyclical Manufacturing",
    "engineering": "Engineering & Projects",
    "auto": "Automotive & EV",
    "airline": "Airlines",
    "shipping": "Shipping",
    "utility": "Utilities",
    "renewable": "Renewable Energy Projects",
    "telecom": "Telecom & Towers",
    "bank": "Banking",
    "insurance": "Insurance",
    "broker": "Securities & Exchanges",
    "assetmgmt": "Asset Management",
    "developer": "Property Development",
    "reit": "REITs & Income-Producing Real Estate",
    "holding": "Holding Company / Conglomerate",
    "mining": "Mining",
    "oilgas": "Oil & Gas E&P",
    "maturepharma": "Mature Pharma",
    "innovativepharma": "Innovative Pharma",
    "biotech": "Pre-Revenue Biotech",
    "crocmo": "CRO / CDMO",
    "meddevice": "Medical Devices",
    "healthservice": "Hospitals & Healthcare Services",
    "distressed": "Distressed & Turnaround",
    "hospitality": "Hotels, Restaurants & Tourism",
    "distribution": "Wholesale & Pharma Distribution",
    "educationservices": "Education & Professional Services",
    "logisticsinfra": "Logistics, Rail & Toll Roads",
    "fintech": "Payments, Fintech & Specialty Finance",
    "defense": "Aerospace & Defense",
    "processmaterials": "Chemicals & Process Materials",
    "midstreamrefining": "Refining, Trading & Midstream",
}

MANUAL = {
    "通用经营": "General Operations",
    "科技制造": "Technology & Manufacturing",
    "交通公用": "Transport & Utilities",
    "金融": "Financials",
    "地产资产": "Real Estate & Assets",
    "资源": "Resources",
    "医疗": "Healthcare",
    "特殊状态": "Special Situations",
    "概念": "Concept",
    "判断": "Judgment",
    "建模": "Modeling",
    "实战": "Casework",
    "事实": "Fact",
    "管理层指引": "Management Guidance",
    "市场预期": "Market Expectations",
    "内部假设": "Internal Assumption",
    "公式推导": "Formula Derivation",
    "主方法": "Primary Method",
    "辅助方法": "Secondary Method",
    "交叉验证": "Cross-check",
    "禁用条件": "Invalidity Conditions",
    "反向DCF": "Reverse DCF",
    "分部SOTP": "Segment SOTP",
    "逐管线rNPV": "Pipeline-by-pipeline rNPV",
    "管线rNPV": "Pipeline rNPV",
    "不确定 / 不适用": "Uncertain / Not Applicable",
    "不强制归类，记录为待补充信息": "No forced classification; record as an information gap.",
    "商业模式初筛": "Business-model Screen",
    "生命周期判断": "Lifecycle Assessment",
    "预测结构初筛": "Forecast-structure Screen",
    "结构与风险判断": "Structure & Risk Assessment",
    "公司的核心价值主要来自哪种经营机制？": "Which operating mechanism is the primary source of the company's value?",
    "公司目前处于怎样的盈利与现金流阶段？": "What is the company's current profitability and cash-flow stage?",
    "最适合采用哪一种自下而上的预测单位？": "Which bottom-up forecasting unit best fits the business?",
    "业务结构和风险中，哪项最需要单独处理？": "Which business-structure or risk factor requires separate treatment?",
}


def collect(value, target: set[str], key: str = "") -> None:
    if isinstance(value, str):
        text = value.strip()
        if CHINESE.search(text) and len(text) <= 800 and key not in {"id", "code", "parentId"}:
            target.add(text)
    elif isinstance(value, list):
        for item in value:
            collect(item, target, key)
    elif isinstance(value, dict):
        for child_key, child in value.items():
            collect(child, target, child_key)


class VisibleTextCollector(HTMLParser):
    def __init__(self, target: set[str]) -> None:
        super().__init__()
        self.target = target

    def handle_data(self, data: str) -> None:
        add_source_text(data, self.target)

    def handle_starttag(self, _tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for key, value in attrs:
            if key in {"placeholder", "title", "aria-label"} and value:
                add_source_text(value, self.target)


def add_source_text(value: str, target: set[str]) -> None:
    text = unescape(value).strip()
    text = re.sub(r"\$\{[^}]+\}", " ", text)
    text = re.sub(r"\s+", " ", text).strip(" ·|-/")
    if CHINESE.search(text) and 0 < len(text) <= 800:
        target.add(text)


def collect_source_code(target: set[str]) -> None:
    for filename in SOURCE_CODE_FILES:
        source = (ROOT / filename).read_text(encoding="utf-8-sig")
        if filename.endswith(".html"):
            parser = VisibleTextCollector(target)
            parser.feed(source)
            continue
        # JavaScript UI copy is held primarily in quoted strings and HTML
        # template literals. Extract the literal bodies, then collect both the
        # complete plain string and visible nodes inside template markup.
        for match in re.finditer(r"(?s)(['\"`])((?:\\.|(?!\1).)*?)\1", source):
            literal = match.group(2).replace("\\n", " ").replace("\\'", "'").replace('\\"', '"')
            if not CHINESE.search(literal):
                continue
            if "<" in literal and ">" in literal:
                parser = VisibleTextCollector(target)
                try:
                    parser.feed(literal)
                except Exception:
                    pass
                for fragment in re.split(r"<[^>]+>|\$\{[^}]+\}", literal):
                    add_source_text(fragment, target)
            else:
                add_source_text(literal, target)


def polish(text: str) -> str:
    replacements = (
        (r"valuation prototype", "valuation archetype"),
        (r"reverse valuation", "reverse DCF"),
        (r"Shenwan", "SWS"),
        (r"price-to-earnings ratio", "P/E"),
        (r"enterprise value\s*/\s*EBITDA", "EV/EBITDA"),
        (r"sum-of-the-parts", "SOTP"),
        (r"research and development", "R&D"),
        (r"risk-adjusted net present value", "rNPV"),
        (r"net present value", "NPV"),
        (r"discounted cash flow", "DCF"),
    )
    result = text
    for pattern, replacement in replacements:
        result = re.sub(pattern, replacement, result, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", result).strip()


def atomic_write(payload: dict[str, str], path: Path) -> None:
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temp, path)


def main() -> None:
    strings: set[str] = set()
    overrides = dict(MANUAL)
    for filename in SOURCE_FILES:
        payload = json.loads((DATA / filename).read_text(encoding="utf-8-sig"))
        collect(payload, strings)
        if filename == "archetypes-codex.json":
            for item in payload:
                if item.get("id") in ARCHETYPE_NAMES:
                    overrides[item["name"]] = ARCHETYPE_NAMES[item["id"]]
    collect_source_code(strings)

    output: dict[str, str] = {}
    for candidate in (OUTPUT, PARTIAL):
        if candidate.exists():
            output.update(json.loads(candidate.read_text(encoding="utf-8-sig")))
            break
    output.update(overrides)

    pending = sorted((text for text in strings if not output.get(text)), key=lambda item: (len(item), item))
    for index, source in enumerate(pending, start=1):
        output[source] = polish(translate.translate(source, "zh", "en"))
        if index % 25 == 0 or index == len(pending):
            atomic_write(output, PARTIAL)
            print(f"translated {index}/{len(pending)}", flush=True)

    output = dict(sorted(output.items(), key=lambda item: item[0]))
    atomic_write(output, OUTPUT)
    PARTIAL.unlink(missing_ok=True)
    print(json.dumps({"output": str(OUTPUT), "sourceStrings": len(strings), "translatedNow": len(pending), "total": len(output)}))


if __name__ == "__main__":
    main()
