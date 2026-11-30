param(
    [switch]$Lan,
    [string]$Ip
)

$ErrorActionPreference = "Stop"

$frontend = Join-Path $PSScriptRoot "../frontend"
$ruta = Join-Path $frontend "angular.json"
$original = [System.IO.File]::ReadAllText($ruta)
$utf8 = [System.Text.UTF8Encoding]::new($false)
$envAnterior = $env:NG_ALLOWED_HOSTS

Push-Location $frontend

try {
    if ($Lan) {
        if (!$Ip) {
            $Ip = (Get-NetIPAddress `
                -InterfaceAlias "Wi-Fi" `
                -AddressFamily IPv4 `
                -ErrorAction SilentlyContinue |
                Where-Object {
                    $_.IPAddress -notlike "169.254.*"
                } |
                Select-Object -First 1).IPAddress
        }

        if (!$Ip) {
            throw "No se encontro IPv4. Usa ipconfig y el parametro -Ip."
        }

        if (!(Get-NetIPAddress -AddressFamily IPv4 |
            Where-Object { $_.IPAddress -eq $Ip })) {
            throw "La IP indicada no pertenece a esta computadora."
        }

        $j = $original | ConvertFrom-Json -AsHashtable
        $p = $j.projects["portal-de-seguimiento-graduados"].architect

        $hostsPermitidos = @("localhost", "127.0.0.1", $Ip)

        $p.build.options.security.allowedHosts = $hostsPermitidos
        $p.serve.options.allowedHosts = $hostsPermitidos
        $p.serve.options.host = "0.0.0.0"

        [System.IO.File]::WriteAllText(
            $ruta,
            ($j | ConvertTo-Json -Depth 100),
            $utf8
        )

        $env:NG_ALLOWED_HOSTS = $hostsPermitidos -join ","

        Write-Host "CELULAR: http://${Ip}:4200" -ForegroundColor Green
    }
    else {
        $env:NG_ALLOWED_HOSTS = "localhost,127.0.0.1"
    }

    Write-Host "PC: http://localhost:4200" -ForegroundColor Green

    npx.cmd ng serve portal-de-seguimiento-graduados
}
finally {
    if ($Lan) {
        [System.IO.File]::WriteAllText(
            $ruta, $original, $utf8
        )
    }

    $env:NG_ALLOWED_HOSTS = $envAnterior
    Pop-Location
}