[CmdletBinding()]
param(
    [string]$Remote = 'origin',
    [string]$Branch = 'main',
    [switch]$SkipPull,
    [switch]$NoRestart,
    [switch]$NoWeb,
    [switch]$Shortcut,
    [string]$PlaywrightMirror = 'https://npmmirror.com/mirrors/playwright',
    [string[]]$ChromeId = @(),
    [string]$PythonExe = ''
)

$ErrorActionPreference = 'Stop'

function Write-Step([string]$Message) {
    Write-Host "`n==> $Message" -ForegroundColor Cyan
}

function Invoke-Checked([string]$Program, [string[]]$Arguments, [string]$WorkDir = '') {
    if ($WorkDir) { Push-Location $WorkDir }
    try {
        & $Program @Arguments
        if ($LASTEXITCODE -ne 0) {
            throw "$Program exited with code $LASTEXITCODE"
        }
    } finally {
        if ($WorkDir) { Pop-Location }
    }
}

function Get-SelfAncestorPids {
    $ids = New-Object 'System.Collections.Generic.HashSet[int]'
    $all = @{}
    foreach ($proc in (Get-CimInstance Win32_Process -ErrorAction SilentlyContinue)) {
        $all[[int]$proc.ProcessId] = [int]$proc.ParentProcessId
    }
    $cur = $PID
    while ($cur -gt 0 -and $ids.Add($cur)) {
        if ($all.ContainsKey($cur)) {
            $cur = $all[$cur]
        } else {
            break
        }
    }
    return $ids
}

function Find-RunningBridgeProcesses {
    $skip = Get-SelfAncestorPids
    $matches = New-Object System.Collections.Generic.List[object]
    $procs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue
    foreach ($proc in $procs) {
        $procId = [int]$proc.ProcessId
        if ($skip.Contains($procId)) { continue }
        $cmd = [string]$proc.CommandLine
        $name = [string]$proc.Name
        if ([string]::IsNullOrWhiteSpace($cmd)) { continue }
        $isBridgeCmd = (
            $cmd -match '(?i)(gemini_bridge\.cli|gemini_bridge\.native_host|gemini-bridge(?:\.exe)?\b)'
        )
        $isUpdateScript = ($cmd -match '(?i)update\.(ps1|cmd)\b')
        if ($isBridgeCmd -and !$isUpdateScript) {
            [void]$matches.Add([PSCustomObject]@{
                ProcessId   = $procId
                Name        = $name
                CommandLine = $cmd
            })
        }
    }
    return $matches
}

function Detect-RunMode($Processes) {
    foreach ($p in $Processes) {
        if ($p.CommandLine -match '(?i)(gemini_bridge\.cli\s+app\b|gemini-bridge(?:\.exe)?["'']?\s+app\b)') {
            return 'app'
        }
    }
    foreach ($p in $Processes) {
        if ($p.CommandLine -match '(?i)(gemini_bridge\.cli\s+serve\b|gemini-bridge(?:\.exe)?["'']?\s+serve\b)') {
            return 'serve'
        }
    }
    return $null
}

function Stop-RunningBridgeProcesses($Processes) {
    if (!$Processes -or $Processes.Count -eq 0) {
        Write-Host '未检测到正在运行的 Gemini Bridge 进程。'
        return
    }
    $pids = @($Processes | ForEach-Object { $_.ProcessId })
    Write-Host ("正在停止运行中的 Gemini Bridge 进程 (PID: {0})..." -f ($pids -join ', '))
    foreach ($id in $pids) {
        Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
    }
    $deadline = (Get-Date).AddSeconds(6)
    while ((Get-Date) -lt $deadline) {
        $alive = @($pids | Where-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue })
        if ($alive.Count -eq 0) { break }
        Start-Sleep -Milliseconds 250
    }
    $stillAlive = @($pids | Where-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue })
    if ($stillAlive.Count -gt 0) {
        throw ("以下进程未能及时退出，请手动关闭后重试 (PID: {0})" -f ($stillAlive -join ', '))
    }
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$installDir = if ($env:GEMINI_BRIDGE_INSTALL_DIR) {
    $env:GEMINI_BRIDGE_INSTALL_DIR
} else {
    Join-Path $env:LOCALAPPDATA 'GeminiBridge\install'
}
$venvBin = Join-Path $installDir 'venv\Scripts'

Write-Host "Gemini Bridge 一键更新与部署" -ForegroundColor Green
Write-Host "源码目录: $repoRoot"
Write-Host "安装目录: $installDir"

if (!(Get-Command git -ErrorAction SilentlyContinue)) {
    throw '未找到 git，请先安装 Git 并确保其在 PATH 中。'
}
if (!(Get-Command node -ErrorAction SilentlyContinue)) {
    throw '未找到 node，请先安装 Node.js 以打包浏览器扩展。'
}

$oldHead = ''
$newHead = ''

if (-not $SkipPull) {
    Write-Step "1/5 检查工作区并拉取 $Remote/$Branch 更新"
    Push-Location $repoRoot
    try {
        $status = & git status --porcelain
        if ($LASTEXITCODE -ne 0) { throw 'git status 执行失败。' }
        if ($status) {
            Write-Host '检测到本地存在未提交或未跟踪的改动，已中止拉取以避免覆盖：' -ForegroundColor Yellow
            $status | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
            throw '请先提交、暂存或清理本地改动后再更新；若仅需部署当前本地代码，可传入 -SkipPull。'
        }

        $currentBranch = (& git rev-parse --abbrev-ref HEAD).Trim()
        if ($LASTEXITCODE -ne 0) { throw '无法获取当前 Git 分支。' }
        if ($currentBranch -ne $Branch) {
            throw "当前位于分支 '$currentBranch'，与目标分支 '$Branch' 不一致；请切换分支或显式传入 -Branch '$currentBranch'。"
        }

        $oldHead = (& git rev-parse --short HEAD).Trim()
        Invoke-Checked 'git' @('pull', '--ff-only', $Remote, $Branch)
        $newHead = (& git rev-parse --short HEAD).Trim()

        if ($oldHead -and $newHead -and ($oldHead -ne $newHead)) {
            Write-Host "代码已更新: $oldHead -> $newHead" -ForegroundColor Green
            & git log --oneline "$oldHead..$newHead"
        } else {
            Write-Host "代码已是最新 ($newHead)，继续执行校验、部署与打包。" -ForegroundColor Green
        }
    } finally {
        Pop-Location
    }
} else {
    Write-Step '1/5 已跳过 Git 拉取（-SkipPull），将直接部署当前本地代码'
    Push-Location $repoRoot
    try {
        $newHead = (& git rev-parse --short HEAD).Trim()
    } finally {
        Pop-Location
    }
}

Write-Step '2/5 校验前端资源清单并打包双端浏览器扩展'
Invoke-Checked 'node' @('extension/sync_assets.mjs', '--check') $repoRoot
Invoke-Checked 'node' @('extension/build.mjs') $repoRoot

Write-Step '3/5 检测并停止运行中的 Gemini Bridge 进程'
$runningProcs = Find-RunningBridgeProcesses
$previousMode = Detect-RunMode $runningProcs
if ($previousMode) {
    Write-Host "检测到更新前运行模式: $previousMode"
}
Stop-RunningBridgeProcesses $runningProcs

$deployDesc = if ($NoWeb) { '后端与桌面伴侣' } else { '后端、桌面伴侣与 Web 插件' }
Write-Step "4/5 部署$deployDesc到本机安装目录"
$installScript = Join-Path $PSScriptRoot 'install.ps1'
$installParams = @{ Desktop = $true }
if (-not $NoWeb) {
    $installParams['Web'] = $true
    if ([string]::IsNullOrWhiteSpace($env:PLAYWRIGHT_DOWNLOAD_HOST) -and -not [string]::IsNullOrWhiteSpace($PlaywrightMirror)) {
        $env:PLAYWRIGHT_DOWNLOAD_HOST = $PlaywrightMirror
        Write-Host "已配置 Playwright 下载镜像: $PlaywrightMirror"
    }
}
if ($Shortcut) { $installParams['Shortcut'] = $true }
if ($ChromeId -and $ChromeId.Count -gt 0) { $installParams['ChromeId'] = $ChromeId }
if ($PythonExe) { $installParams['PythonExe'] = $PythonExe }
& $installScript @installParams

Write-Step '5/5 按原运行模式恢复服务'
if ($NoRestart) {
    Write-Host '已指定 -NoRestart，跳过自动重启。'
} elseif ($previousMode -eq 'app') {
    $pythonw = Join-Path $venvBin 'pythonw.exe'
    $launcher = if (Test-Path $pythonw) { $pythonw } else { Join-Path $venvBin 'python.exe' }
    Write-Host '正在重新启动 Gemini Bridge 桌面伴侣 (app)...'
    Start-Process -FilePath $launcher -ArgumentList @('-m', 'gemini_bridge.cli', 'app') -WorkingDirectory $env:USERPROFILE
} elseif ($previousMode -eq 'serve') {
    $bridgeExe = Join-Path $venvBin 'gemini-bridge.exe'
    Write-Host '正在后台重新启动 Gemini Bridge 服务 (serve)...'
    Start-Process -FilePath $bridgeExe -ArgumentList @('serve') -WorkingDirectory $env:USERPROFILE -WindowStyle Hidden
} else {
    Write-Host '更新前未运行 Gemini Bridge，保持未启动状态。'
}

Write-Host "`n========================================" -ForegroundColor Green
Write-Host 'Gemini Bridge 更新、部署与扩展打包已完成！' -ForegroundColor Green
if ($newHead) { Write-Host "当前版本提交: $newHead" }
Write-Host "Chromium 解压目录: $(Join-Path $repoRoot 'dist\chromium')"
Write-Host "Chromium ZIP 包  : $(Join-Path $repoRoot 'dist\gemini-bridge-chromium.zip')"
Write-Host "Firefox  ZIP 包  : $(Join-Path $repoRoot 'dist\gemini-bridge-firefox.zip')"
Write-Host '提示: 如浏览器已加载 dist\chromium 解压扩展，请在扩展管理页点击一次“重新加载”使其生效。' -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Green
