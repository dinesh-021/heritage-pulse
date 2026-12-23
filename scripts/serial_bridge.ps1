<#
.SYNOPSIS
  HeritagePulse USB Serial-to-HTTP Bridge for Windows (hp-hw/1.0)
.DESCRIPTION
  Reads @HP_JSON: and @HP_SOS: frames emitted by zone_node_esp32.ino over USB Serial
  and relays them to the HeritagePulse backend, writing LOCK:1 / LOCK:0 directives back.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/serial_bridge.ps1 -Port COM3 -ServerUrl http://localhost:4000
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$Port,
  [int]$BaudRate = 115200,
  [string]$ServerUrl = "http://localhost:4000",
  [string]$NodeKey = ""
)

$serial = New-Object System.IO.Ports.SerialPort $Port, $BaudRate, None, 8, One
$serial.ReadTimeout = 1000
$serial.Open()
Write-Host "[BRIDGE] Connected to $Port @ $BaudRate baud -> $ServerUrl"

$headers = @{ "Content-Type" = "application/json" }
if ($NodeKey -ne "") {
  $headers["X-HP-Node-Key"] = $NodeKey
}

try {
  while ($true) {
    try {
      $line = $serial.ReadLine().Trim()
    } catch [System.TimeoutException] {
      continue
    }

    if ($line.StartsWith("@HP_JSON:")) {
      $jsonBody = $line.Substring(9)
      try {
        $resp = Invoke-RestMethod -Uri "$ServerUrl/api/telemetry" -Method Post -Headers $headers -Body $jsonBody
        $lockBit = if ($resp.directives.recoveryLocked) { "1" } else { "0" }
        $serial.WriteLine("LOCK:$lockBit")
        Write-Host "[TELEMETRY] zone=$($resp.zone.id) stress=$($resp.zone.stressScore)% -> LOCK:$lockBit"
      } catch {
        Write-Warning "[TELEMETRY] Relay error: $_"
      }
    } elseif ($line.StartsWith("@HP_SOS:") -or $line.StartsWith("@HP_BLE_SOS:")) {
      $payload = if ($line.StartsWith("@HP_SOS:")) { $line.Substring(8) } else {
        $rawSms = $line.Substring(12)
        (@{ rawSms = $rawSms } | ConvertTo-Json -Compress)
      }
      try {
        $resp = Invoke-RestMethod -Uri "$ServerUrl/api/sos" -Method Post -Headers $headers -Body $payload
        Write-Host "[SOS] Logged $($resp.alert.id) -> exit=$($resp.alert.assignedExit)"
      } catch {
        Write-Warning "[SOS] Relay error: $_"
      }
    }
  }
} finally {
  if ($serial.IsOpen) { $serial.Close() }
}
