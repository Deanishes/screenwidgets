# Cast Helper for the "YouTube Cast" iCUE widget.
#
# The Chrome extension sends videos here; the widget shows the player page this
# helper serves. It listens ONLY on this PC (http://localhost:51724).
#
# Why the player page is served from here: YouTube refuses to play embedded
# videos in pages without a normal web address (Error 153), which a widget
# loaded by iCUE may not have. A page from http://localhost works.
#
# Endpoints:
#   GET  /player                         -> the full-screen player page (widget iframes this)
#   GET  /state                          -> what should be playing + what the player reports
#   POST /cast?v=VIDEOID&t=SECONDS&title=TITLE
#   POST /control?action=pause|play|stop
#   POST /report?state=..&muted=..&time=..   (sent by the player page)
#
# Run it with start-cast-helper.cmd, or install-startup.cmd to start it with Windows.

param(
    [int]$Port = 51724
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$playerPath = Join-Path $here 'player.html'

$script:cast = [ordered]@{ seq = 0; videoId = ''; start = 0; title = ''; commandSeq = 0; command = '' }
$script:report = [ordered]@{ state = 'idle'; muted = $false; time = 0; at = [DateTime]::MinValue }

# Ordinary websites must not be able to control the screen. Allow: no origin,
# the extension (chrome-extension://), and this helper's own player page.
function Test-OriginAllowed([string]$origin) {
    if ([string]::IsNullOrEmpty($origin) -or $origin -eq 'null') { return $true }
    if ($origin -notmatch '^https?://') { return $true }
    return $origin -match '^https?://(localhost|127\.0\.0\.1)(:\d+)?$'
}

function Send-Body($ctx, [int]$status, [string]$contentType, [string]$text) {
    $res = $ctx.Response
    $res.StatusCode = $status
    $res.Headers['Access-Control-Allow-Origin'] = '*'
    $res.Headers['Cache-Control'] = 'no-store'
    if ($null -ne $text) {
        $res.ContentType = $contentType
        $bytes = [Text.Encoding]::UTF8.GetBytes($text)
        $res.ContentLength64 = $bytes.Length
        $res.OutputStream.Write($bytes, 0, $bytes.Length)
    }
    $res.Close()
}

function Send-Json($ctx, [int]$status, $body) {
    Send-Body $ctx $status 'application/json; charset=utf-8' ($body | ConvertTo-Json -Compress -Depth 4)
}

function Get-State {
    $age = -1
    if ($script:report.at -ne [DateTime]::MinValue) {
        $age = [int]([DateTime]::UtcNow - $script:report.at).TotalSeconds
    }
    [ordered]@{
        seq        = $script:cast.seq
        videoId    = $script:cast.videoId
        start      = $script:cast.start
        title      = $script:cast.title
        commandSeq = $script:cast.commandSeq
        command    = $script:cast.command
        player     = [ordered]@{
            state = $script:report.state
            muted = $script:report.muted
            time  = $script:report.time
            age   = $age     # seconds since the widget's player last checked in (-1 = never)
        }
    }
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
        Send-Body $ctx 204 $null $null
        return
    }

    $path = $req.Url.AbsolutePath.TrimEnd('/').ToLowerInvariant()
    $q = $req.QueryString
    $isPost = $req.HttpMethod -eq 'POST'

    switch ($path) {
        '/player' {
            Send-Body $ctx 200 'text/html; charset=utf-8' ([IO.File]::ReadAllText($playerPath))
        }
        '/state' {
            Send-Json $ctx 200 (Get-State)
        }
        '/cast' {
            if (-not $isPost) { Send-Json $ctx 405 @{ error = 'use POST' }; return }
            $v = [string]$q['v']
            if ($v -notmatch '^[A-Za-z0-9_-]{11}$') { Send-Json $ctx 400 @{ error = 'v must be a YouTube video id' }; return }
            $t = 0.0
            [void][double]::TryParse([string]$q['t'], [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$t)
            $title = [string]$q['title']
            if ($title.Length -gt 200) { $title = $title.Substring(0, 200) }
            $script:cast.seq++
            $script:cast.videoId = $v
            $script:cast.start = [Math]::Max(0, [Math]::Floor($t))
            $script:cast.title = $title
            Write-Host "Cast $v at $($script:cast.start)s  $title"
            Send-Json $ctx 200 (Get-State)
        }
        '/control' {
            if (-not $isPost) { Send-Json $ctx 405 @{ error = 'use POST' }; return }
            $action = [string]$q['action']
            if ($action -notin @('pause', 'play', 'stop')) { Send-Json $ctx 400 @{ error = 'action must be pause, play or stop' }; return }
            $script:cast.commandSeq++
            $script:cast.command = $action
            if ($action -eq 'stop') { $script:cast.videoId = ''; $script:cast.title = '' }
            Send-Json $ctx 200 (Get-State)
        }
        '/report' {
            if (-not $isPost) { Send-Json $ctx 405 @{ error = 'use POST' }; return }
            $state = [string]$q['state']
            if ($state -notmatch '^[a-z]{1,12}$') { $state = 'unknown' }
            $time = 0.0
            [void][double]::TryParse([string]$q['time'], [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$time)
            $script:report.state = $state
            $script:report.muted = ([string]$q['muted']) -eq 'true'
            $script:report.time = [Math]::Floor($time)
            $script:report.at = [DateTime]::UtcNow
            Send-Json $ctx 200 @{ ok = $true }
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
    Write-Host "Could not listen on port $Port. Is the Cast Helper already running?"
    exit 1
}

Write-Host "Cast Helper running on http://localhost:$Port  (Ctrl+C to stop)"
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
