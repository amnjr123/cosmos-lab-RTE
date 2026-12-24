# Use a workspace-local Node installation when available.
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
$originalPath = $env:PATH
try {
    $localRuntime = Join-Path $PSScriptRoot '.tools\node_modules\node-win-x64\bin'
    if (Test-Path -LiteralPath "$localRuntime\node.exe") {
        $env:PATH = "$localRuntime;$env:PATH"
    }
    if (-not (Test-Path -LiteralPath 'node_modules\@angular\cli\bin\ng.js')) {
        npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    }
    node node_modules/@angular/cli/bin/ng.js serve
} finally {
    $env:PATH = $originalPath
    Pop-Location
}
