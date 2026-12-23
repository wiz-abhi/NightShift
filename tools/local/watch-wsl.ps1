# Run in a dedicated Windows PowerShell window. Keep the laptop plugged in and open.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$ExpectedSha,
    [Parameter(Mandatory)][ValidatePattern('^/[a-zA-Z0-9_./-]+$')][string]$Root,
    [switch]$Wall
)
$ErrorActionPreference = 'Stop'
if (-not ('RetryLedger.Power' -as [type])) {
    Add-Type -Namespace RetryLedger -Name Power -MemberDefinition @'
    [System.Runtime.InteropServices.DllImport("kernel32.dll")]
    public static extern uint SetThreadExecutionState(uint flags);
'@
}
$mode = if ($Wall) { 'wall' } else { 'fast' }
# ES_CONTINUOUS | ES_SYSTEM_REQUIRED. Display sleep is still allowed.
if ([RetryLedger.Power]::SetThreadExecutionState(2147483649) -eq 0) {
    throw 'Windows rejected the temporary sleep request.'
}
try {
    wsl.exe -d Ubuntu --exec bash "$Root/public-main/tools/local/session.sh" $Root $ExpectedSha $mode
    if ($LASTEXITCODE -ne 0) { throw "Watch or evidence check failed ($LASTEXITCODE)." }
} finally {
    [void][RetryLedger.Power]::SetThreadExecutionState(2147483648)
}
