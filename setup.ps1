$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User') + ';' + $env:Path
}
function Run-Native { param([string]$Exe,[string[]]$Arguments) & $Exe @Arguments; if ($LASTEXITCODE -ne 0) { throw "$Exe failed: $LASTEXITCODE" } }
$node = Get-Command node.exe -ErrorAction SilentlyContinue
$valid = $false
if ($node) { $valid = [int]((& node.exe -p 'process.versions.node.split(".")[0]')) -ge 24 }
if (-not $valid -or -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) { throw 'WinGet required for automatic Node installation. Install App Installer or Node.js 24+ from nodejs.org.' }
  Run-Native winget.exe @('install','--id','OpenJS.NodeJS.LTS','--exact','--accept-package-agreements','--accept-source-agreements')
  Refresh-Path
}
Run-Native node.exe @('-e','if(+process.versions.node.split(".")[0]<24)process.exit(1)')
Run-Native npm.cmd @('ci')
& node.exe --input-type=module -e 'import {findBrowser} from "./src/platform/browser.mjs"; import {options} from "./src/config/settings.mjs"; process.exit(findBrowser(options())?0:1)'
if ($LASTEXITCODE -ne 0) {
  if (Get-Command winget.exe -ErrorAction SilentlyContinue) {
    Run-Native winget.exe @('install','--id','Google.Chrome','--exact','--accept-package-agreements','--accept-source-agreements')
    Refresh-Path
  } else { Run-Native npx.cmd @('--no-install','playwright','install','chromium') }
}
Run-Native npm.cmd @('run','doctor')
Write-Host 'Setup complete. Run npm run start -- https://www.tiktok.com/@USERNAME/live'
