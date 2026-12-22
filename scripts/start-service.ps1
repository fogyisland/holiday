# Windows 后台启动脚本（计划任务登录自启 / 手动运维均可）。
# 与 `npm start` 等价，但隐藏窗口并把日志写入 logs/service.out.log 与 logs/service.err.log。
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
if (-not (Test-Path $logDir)) {
  New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

# 端口默认取 package.json 的 config.port（与全站唯一端口来源保持一致），环境变量可覆盖。
$port = 3856
try {
  $pkg = Get-Content (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($pkg.config -and $pkg.config.port) { $port = [int]$pkg.config.port }
} catch {
  Write-Warning "[holiday] 读取 package.json 端口失败，使用默认 3856：$($_.Exception.Message)"
}
if ($env:PORT) { $port = [int]$env:PORT }

# 已在运行则跳过，避免登录自启时重复拉起。
$listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($listener) {
  Write-Output "[holiday] 端口 $port 已在监听（PID $($listener[0].OwningProcess)），跳过启动"
  exit 0
}

$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if ($nodeCommand) {
  $node = $nodeCommand.Source
} else {
  $node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
}
if (-not (Test-Path $node)) {
  Write-Error "[holiday] 未找到 node 可执行文件：$node"
  exit 1
}

$outLog = Join-Path $logDir 'service.out.log'
$errLog = Join-Path $logDir 'service.err.log'
$child = Start-Process -FilePath $node -ArgumentList 'scripts\start.mjs' -WorkingDirectory $root -WindowStyle Hidden `
  -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
Write-Output "[holiday] 已启动（launcher PID=$($child.Id)），日志目录：$logDir"
