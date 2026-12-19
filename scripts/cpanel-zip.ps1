function New-CPanelZip {
 param([string]$SourcePath,[string]$DestinationPath)
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 Add-Type -AssemblyName System.IO.Compression
 $sourceRoot=[IO.Path]::GetFullPath($SourcePath).TrimEnd([char[]]'\/')
 $archive=[IO.Compression.ZipFile]::Open($DestinationPath,[IO.Compression.ZipArchiveMode]::Create)
 try {
  foreach($directory in Get-ChildItem -LiteralPath $sourceRoot -Recurse -Directory){
   $relative=$directory.FullName.Substring($sourceRoot.Length).TrimStart([char[]]'\/').Replace('\','/')+'/'
   $entry=$archive.CreateEntry($relative)
   $entry.ExternalAttributes=1106051088 # Unix directory 0755, DOS directory bit.
  }
  foreach($file in Get-ChildItem -LiteralPath $sourceRoot -Recurse -File){
   $relative=$file.FullName.Substring($sourceRoot.Length).TrimStart([char[]]'\/').Replace('\','/')
   $entry=[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$relative,[IO.Compression.CompressionLevel]::Optimal)
   $entry.ExternalAttributes=-2119958528 # Unix regular file 0644.
  }
 } finally {$archive.Dispose()}
 # Windows .NET labels the archive as DOS. Mark each central entry as Unix so
 # Linux extractors honor the explicit directory/file modes above.
 $bytes=[IO.File]::ReadAllBytes($DestinationPath)
 $end=$bytes.Length-22
 while($end -ge [Math]::Max(0,$bytes.Length-65557) -and [BitConverter]::ToUInt32($bytes,$end) -ne 101010256){$end--}
 if($end -lt 0 -or [BitConverter]::ToUInt32($bytes,$end) -ne 101010256){throw 'Invalid ZIP directory'}
 $count=[BitConverter]::ToUInt16($bytes,$end+10)
 $position=[int][BitConverter]::ToUInt32($bytes,$end+16)
 for($index=0;$index -lt $count;$index++){
  if([BitConverter]::ToUInt32($bytes,$position) -ne 33639248){throw 'Invalid ZIP entry'}
  $bytes[$position+5]=3
  $position+=46+[BitConverter]::ToUInt16($bytes,$position+28)+[BitConverter]::ToUInt16($bytes,$position+30)+[BitConverter]::ToUInt16($bytes,$position+32)
 }
 [IO.File]::WriteAllBytes($DestinationPath,$bytes)
}
