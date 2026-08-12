#ifndef AppVersion
  #define AppVersion "2.2.0"
#endif
#ifndef SourceDir
  #error SourceDir must point to the PyInstaller application directory.
#endif
#ifndef OutputDir
  #define OutputDir "."
#endif

[Setup]
AppId={{B9FD61F8-6FB2-41F2-A309-E7EAEC9A84AF}
AppName=ValueGrid 估值矩阵
AppVersion={#AppVersion}
AppPublisher=ValueGrid
VersionInfoVersion={#AppVersion}
VersionInfoCompany=ValueGrid
VersionInfoDescription=Industry-driven valuation intelligence and research workspace
VersionInfoProductName=ValueGrid 估值矩阵
DefaultDirName={localappdata}\Programs\ValueGrid
DefaultGroupName=ValueGrid 估值矩阵
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutputDir}
OutputBaseFilename=ValueGrid-估值矩阵-v{#AppVersion}-Setup
SetupIconFile={#SourceDir}\_internal\valuation-desk.ico
UninstallDisplayIcon={app}\ValueGrid.exe
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern dynamic
CloseApplications=yes
RestartApplications=no
UsePreviousAppDir=yes
ChangesAssociations=no

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\ValueGrid 估值矩阵"; Filename: "{app}\ValueGrid.exe"; Parameters: "--open-browser"; WorkingDir: "{app}"
Name: "{autodesktop}\ValueGrid 估值矩阵"; Filename: "{app}\ValueGrid.exe"; Parameters: "--open-browser"; WorkingDir: "{app}"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "创建桌面快捷方式"; GroupDescription: "快捷方式："; Flags: checkedonce

[Run]
Filename: "{app}\ValueGrid.exe"; Parameters: "--open-browser"; Description: "启动 ValueGrid 估值矩阵"; Flags: nowait postinstall skipifsilent
