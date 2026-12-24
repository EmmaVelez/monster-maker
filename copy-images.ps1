# Script to copy monster artwork to the project

$source = "C:\Users\Manny\Documents\My Games\Tabletop Simulator\Mods\Images\monster"
$dest = "C:\Users\Manny\dev\monster-maker\client\public\cards"

# Create destination if it doesn't exist
if (!(Test-Path $dest)) {
    New-Item -ItemType Directory -Path $dest | Out-Null
}

# Get all PNG and JPG files
Get-ChildItem -Path $source -Include "*.png", "*.jpg", "*.jpeg" | ForEach-Object {
    $basename = $_.Name
    Copy-Item -Path $_.FullName -Destination "$dest\$basename" -ErrorAction SilentlyContinue
}

Write-Host "Images copied to $dest"
