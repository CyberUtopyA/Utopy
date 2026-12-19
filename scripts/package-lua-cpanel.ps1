param([string]$Workspace = (Split-Path -Parent $PSScriptRoot),[ValidateSet('LUA','BASSI','MT','UTOPY')][string]$Name='LUA',[string]$BuildDirectory='dist')
$ErrorActionPreference='Stop'
$projectPath=[IO.Path]::GetFullPath($Workspace)
$distPath=[IO.Path]::GetFullPath((Join-Path $projectPath $BuildDirectory))
if(!(Test-Path -LiteralPath (Join-Path $distPath 'index.html'))){throw 'Ejecutá pnpm build primero.'}
if($Name -in @('BASSI','UTOPY')){
 $feedPath=Join-Path $distPath 'assets/node-media/bassi/feed.json'
 $feed=Get-Content -LiteralPath $feedPath -Raw | ConvertFrom-Json
 foreach($post in $feed.posts){
  foreach($asset in $post.assets){
   $mediaPath=Join-Path $distPath $asset.url.TrimStart('/')
   if(!(Test-Path -LiteralPath $mediaPath) -or (Get-FileHash -LiteralPath $mediaPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $asset.checksum){throw 'Falta un video de Bassi o no coincide con el catálogo.'}
  }
 }
}
$packagePath=Join-Path $projectPath 'artifacts/lua-cpanel'
New-Item -ItemType Directory -Path $packagePath -Force | Out-Null
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
$stagePath=Join-Path $packagePath "web-$stamp"
New-Item -ItemType Directory -Path $stagePath | Out-Null
# Preserve live server configuration and endpoints. Package only built public assets.
$preserve=@('utopy-bootstrap-nodes.json','lua-node.json','bassi-node.json')
$generatedRoot=@('index.html','sw.js','registerSW.js','manifest.webmanifest')
foreach($file in Get-ChildItem -LiteralPath $distPath -Recurse -File){
 $relative=$file.FullName.Substring($distPath.Length).TrimStart([char[]]'\/')
 if($relative -notmatch '^assets[\\/]' -and $relative -notin $generatedRoot){continue}
 if($file.Extension -in @('.php','.map') -or $relative -in $preserve){continue}
 if($relative -match '(^|[\\/])\.env|\.(sqlite|db|pem|key|p12|pfx)$'){throw 'Se detectó un archivo no publicable.'}
 $destination=Join-Path $stagePath $relative
 New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
 Copy-Item -LiteralPath $file.FullName -Destination $destination
}
if($Name -eq 'UTOPY'){
 Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/node-content/ENTREGA-CPANEL.txt') -Destination (Join-Path $stagePath 'LEEME-ACTUALIZAR.txt')
 Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/node-content/INGRESO-GESTION.txt') -Destination (Join-Path $stagePath 'INGRESO-GESTION.txt')
 Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/node-content/INVITACIONES.txt') -Destination (Join-Path $stagePath 'INVITACIONES.txt')
 Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/node-content/INSTALAR-ACCESO-CPANEL.txt') -Destination (Join-Path $stagePath 'INSTALAR-ACCESO-CPANEL.txt')
}elseif($Name -eq 'MT'){
 Copy-Item -LiteralPath (Join-Path $projectPath 'docs/MT_EVOLUCION.md') -Destination (Join-Path $stagePath 'MT-LEEME.md')
 Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/lua/LEEME-LUA.txt') -Destination (Join-Path $stagePath 'LEEME-ACTUALIZAR.txt')
}elseif($Name -eq 'BASSI'){
 Copy-Item -LiteralPath (Join-Path $projectPath 'docs/BASSI_IMPLEMENTACION.md') -Destination (Join-Path $stagePath 'BASSI-LEEME.md')
 Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/bassi/LEEME-ACTUALIZAR.txt') -Destination (Join-Path $stagePath 'LEEME-ACTUALIZAR.txt')
}else{
 Copy-Item -LiteralPath (Join-Path $projectPath 'deploy/lua/LEEME-LUA.txt') -Destination (Join-Path $stagePath 'LEEME-LUA.txt')
}
$zipPath=Join-Path $packagePath "$Name-ACTUALIZACION-WEB-$stamp.zip"
. (Join-Path $PSScriptRoot 'cpanel-zip.ps1')
New-CPanelZip -SourcePath $stagePath -DestinationPath $zipPath
Get-Item -LiteralPath $zipPath | Select-Object FullName,Length
