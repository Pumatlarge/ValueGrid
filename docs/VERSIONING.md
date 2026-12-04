# Versioning / 版本规范

- Product / 软件: `0.1.1`; use three-component semantic versions. The authoritative product value is `package.json`. Public tags and existing release artifacts are immutable.
- Template / 模型: each manifest record identifies its own template revision and SHA-256. Current templates remain at `3.0.0`; do not rename or overwrite existing company copies for an application-only change.
- Workspace / 研究档案: its schema version (currently `1.1`) is independent of application release. Breaking schema changes require migrations and backups.
- Reference data / 参考数据: record source and snapshot date; dataset schema versions are internal, not product versions.

Patch releases address compatible fixes; minor releases add substantial capabilities. Historical materials are named by purpose in the maintainer's separate archive, not by application version. See [SemVer](https://semver.org/).
