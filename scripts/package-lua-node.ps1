param([string]$Workspace = (Split-Path -Parent $PSScriptRoot),[ValidateSet('LUA','BASSI')][string]$Name='LUA',[string]$ApplicationRoot='')
$ErrorActionPreference='Stop'
$projectPath=[IO.Path]::GetFullPath($Workspace)
$outputPath=Join-Path $projectPath 'artifacts/lua-cpanel'
New-Item -ItemType Directory -Path $outputPath -Force | Out-Null
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
$stagePath=Join-Path $outputPath "node-$stamp"
New-Item -ItemType Directory -Path $stagePath | Out-Null
$files=@('src/booking/contracts.mjs','src/booking/presentationTemplates.mjs','vendor/utopy-2.0.0-beta.3-interface-a2e06908.tgz')
$files+='src/communication/contracts.mjs'
$files+='src/mobility/contracts.mjs'
$files+=@('identity-access','directory-host','managed-host','deployment','enroll-access','wallet-evidence') | ForEach-Object { 'server/booking/'+$_+'.mjs' }
$files+=@('communication-host','communication-meta','place-search','mobility','raffles','node-content','content-processor','host-media') | ForEach-Object { 'server/booking/'+$_+'.mjs' }
$files+=@('store','http','workshop','runtime-adapter','run','media','existing-media-adapter','admin-invitations','node-host','file-host','provision-node','preflight','communication','communication-telegram','communication-webhook') | ForEach-Object { 'server/booking/'+$_+'.mjs' }
foreach($relative in $files){
 $destination=Join-Path $stagePath $relative
 New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
 Copy-Item -LiteralPath (Join-Path $projectPath $relative) -Destination $destination
}
Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/lua-node/package.json') -Destination (Join-Path $stagePath 'package.json')
if($ApplicationRoot){
 if($ApplicationRoot -notmatch '^/[a-zA-Z0-9_./-]+$' -or $ApplicationRoot -match '(^|/)\.\.(/|$)'){throw 'ApplicationRoot debe ser una ruta absoluta Linux sin segmentos relativos.'}
 $hostPackage=Get-Content -LiteralPath (Join-Path $stagePath 'package.json') -Raw | ConvertFrom-Json
 $hostPackage.dependencies.utopy='file:'+$ApplicationRoot.TrimEnd('/')+'/vendor/utopy-2.0.0-beta.3-interface-a2e06908.tgz'
 [IO.File]::WriteAllText((Join-Path $stagePath 'package.json'),($hostPackage | ConvertTo-Json -Depth 10),(New-Object Text.UTF8Encoding($false)))
}
Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/lua-node/app.cjs') -Destination (Join-Path $stagePath 'app.cjs')
Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/lua-node/deployment.json') -Destination (Join-Path $stagePath 'deployment.json')
Copy-Item -LiteralPath (Join-Path $projectPath 'docs/LUA_ENTREGA_AUTOMATICA.md') -Destination (Join-Path $stagePath 'INSTALAR.md')
Copy-Item -LiteralPath (Join-Path $projectPath 'docs/COMUNICACION_VIVA.md') -Destination (Join-Path $stagePath 'COMUNICACION-VIVA.md')
Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/node-content/INGRESO-GESTION.txt') -Destination (Join-Path $stagePath 'INGRESO-GESTION.txt')
Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/node-content/INVITACIONES.txt') -Destination (Join-Path $stagePath 'INVITACIONES.txt')
Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/node-content/INSTALAR-ACCESO-CPANEL.txt') -Destination (Join-Path $stagePath 'INSTALAR-ACCESO-CPANEL.txt')
if($Name -eq 'BASSI'){Copy-Item -LiteralPath (Join-Path $projectPath 'docs/BASSI_IMPLEMENTACION.md') -Destination (Join-Path $stagePath 'BASSI-LEEME.md')}
$zipPath=Join-Path $outputPath "$Name-SERVIDOR-NODE-$stamp.zip"
. (Join-Path $PSScriptRoot 'cpanel-zip.ps1')
New-CPanelZip -SourcePath $stagePath -DestinationPath $zipPath
Get-Item -LiteralPath $zipPath | Select-Object FullName,Length
