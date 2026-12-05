# Volume Helper for the "Volume Control" iCUE widget.
#
# iCUE widgets cannot change Windows volume themselves, so this tiny local
# server does it for them. It listens ONLY on this PC (http://localhost:51723)
# and only controls the default playback device's volume and mute.
#
# Endpoints (JSON):
#   GET  /state                 -> { volume, muted, device }
#   POST /volume?value=0..100   -> sets master volume, returns state
#   POST /mute?value=true|false|toggle
#
# Run it with start-volume-helper.cmd, or install-startup.cmd to start it with Windows.

param(
    [int]$Port = 51723
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

# --- Audio backend ----------------------------------------------------------
# VOLUME_HELPER_FAKE=1 swaps in an in-memory stand-in (used for testing off Windows).
if ($env:VOLUME_HELPER_FAKE) {
    $script:fake = @{ volume = 42; muted = $false; device = 'Speakers (Test Device)' }
    function Get-AudioState { [ordered]@{ volume = $script:fake.volume; muted = $script:fake.muted; device = $script:fake.device } }
    function Set-AudioVolume([int]$v) { $script:fake.volume = [Math]::Max(0, [Math]::Min(100, $v)) }
    function Set-AudioMute([bool]$m) { $script:fake.muted = $m }
} else {
    if (-not ('WidgetAudio.Endpoint' -as [type])) {
        Add-Type -TypeDefinition (Get-Content -Raw -Path (Join-Path $here 'AudioEndpoint.cs'))
    }
    function Get-AudioState {
        [ordered]@{
            volume = [WidgetAudio.Endpoint]::GetVolume()
            muted  = [WidgetAudio.Endpoint]::GetMute()
            device = [WidgetAudio.Endpoint]::GetDeviceName()
        }
    }
    function Set-AudioVolume([int]$v) { [WidgetAudio.Endpoint]::SetVolume($v) }
    function Set-AudioMute([bool]$m) { [WidgetAudio.Endpoint]::SetMute($m) }
}

# --- HTTP -------------------------------------------------------------------
# Web pages in your browser must not be able to change your volume, so requests
# that come from an ordinary website (an http/https Origin that isn't this PC)
# are refused. The iCUE widget sends no such origin.
function Test-OriginAllowed([string]$origin) {
    if ([string]::IsNullOrEmpty($origin) -or $origin -eq 'null') { return $true }
    if ($origin -notmatch '^https?://') { return $true }
    return $origin -match '^https?://(localhost|127\.0\.0\.1)(:\d+)?$'
}

function Send-Json($ctx, [int]$status, $body) {
    $res = $ctx.Response
    $res.StatusCode = $status
    $res.ContentType = 'application/json'
    $res.Headers['Access-Control-Allow-Origin'] = '*'
    $res.Headers['Cache-Control'] = 'no-store'
    if ($null -ne $body) {
        $bytes = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Compress))
        $res.ContentLength64 = $bytes.Length
        $res.OutputStream.Write($bytes, 0, $bytes.Length)
    }
    $res.Close()
}

function Invoke-Request($ctx) {
    $req = $ctx.Request
    $origin = $req.Headers['Origin']
    if (-not (Test-OriginAllowed $origin)) {
        Write-Host "Refused request from $origin"
        Send-Json $ctx 403 @{ error = 'origin not allowed' }
        return
    }

    if ($req.HttpMethod -eq 'OPTIONS') {
        $ctx.Response.Headers['Access-Control-Allow-Methods'] = 'GET, POST'
        Send-Json $ctx 204 $null
        return
    }

    $path = $req.Url.AbsolutePath.TrimEnd('/').ToLowerInvariant()
    $value = $req.QueryString['value']

    switch ($path) {
        '/state' {
            Send-Json $ctx 200 (Get-AudioState)
        }
        '/volume' {
            if ($req.HttpMethod -ne 'POST') { Send-Json $ctx 405 @{ error = 'use POST' }; return }
            $v = 0
            if (-not [int]::TryParse($value, [ref]$v)) { Send-Json $ctx 400 @{ error = 'value must be 0-100' }; return }
            Set-AudioVolume $v
            Send-Json $ctx 200 (Get-AudioState)
        }
        '/mute' {
            if ($req.HttpMethod -ne 'POST') { Send-Json $ctx 405 @{ error = 'use POST' }; return }
            switch ($value) {
                'true'   { Set-AudioMute $true }
                'false'  { Set-AudioMute $false }
                'toggle' { Set-AudioMute (-not (Get-AudioState).muted) }
                default  { Send-Json $ctx 400 @{ error = 'value must be true, false or toggle' }; return }
            }
            Send-Json $ctx 200 (Get-AudioState)
        }
        default {
            Send-Json $ctx 404 @{ error = 'not found' }
        }
    }
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try {
    $listener.Start()
} catch {
    Write-Host "Could not listen on port $Port. Is the Volume Helper already running?"
    exit 1
}

Write-Host "Volume Helper running on http://localhost:$Port  (Ctrl+C to stop)"
try {
    while ($listener.IsListening) {
        $task = $listener.GetContextAsync()
        while (-not $task.Wait(500)) { }   # wake up regularly so Ctrl+C works
        $ctx = $task.Result
        try {
            Invoke-Request $ctx
        } catch {
            Write-Host "Error: $($_.Exception.Message)"
            try { Send-Json $ctx 500 @{ error = $_.Exception.Message } } catch { }
        }
    }
} finally {
    $listener.Stop()
    $listener.Close()
}
