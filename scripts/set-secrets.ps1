<#
  Enregistre les clés du projet dans les variables d'environnement Windows de l'utilisateur,
  sans jamais les afficher ni les écrire dans l'historique du terminal.

  Usage (dans votre propre terminal PowerShell) :
    powershell -ExecutionPolicy Bypass -File scripts\set-secrets.ps1          # demande les clés manquantes
    powershell -ExecutionPolicy Bypass -File scripts\set-secrets.ps1 -All     # redemande toutes les clés
    powershell -ExecutionPolicy Bypass -File scripts\set-secrets.ps1 -Status  # état seulement
    powershell -ExecutionPolicy Bypass -File scripts\set-secrets.ps1 -DbPassword -PoolerHost aws-1-eu-west-1.pooler.supabase.com
      # demande seulement le mot de passe de la base et compose TRAVEL_SUPABASE_DB_URL (Session pooler)
      # à partir de TRAVEL_SUPABASE_URL ; l'hôte du pooler figure dans Supabase > Connect > Session pooler

  La saisie est masquée : collez la valeur (clic droit ou Ctrl+V) puis Entrée.
  Une valeur vide laisse la variable inchangée. Les clés live sont refusées.
#>
param([switch]$All, [switch]$Status, [switch]$DbPassword, [string]$PoolerHost)

function Get-JwtRole([string]$v) {
  try {
    $p = $v.Split('.')[1].Replace('-', '+').Replace('_', '/')
    while ($p.Length % 4) { $p += '=' }
    return ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p)) | ConvertFrom-Json).role
  } catch { return $null }
}

$vars = [ordered]@{
  'TRAVEL_SUPABASE_URL' = @{
    Aide  = "Supabase > Project Settings > Data API > Project URL (https://xxxx.supabase.co)"
    Check = { param($v) if ($v -match '^https://[a-z0-9]{20}\.supabase\.co/?$') { $null } else { "format attendu : https://<ref>.supabase.co" } }
  }
  'TRAVEL_SUPABASE_PUBLISHABLE_KEY' = @{
    Aide  = "Supabase > Project Settings > API Keys > Publishable key (sb_publishable_...) ou clé anon (legacy)"
    Check = { param($v) if ($v -match '^sb_publishable_' -or (Get-JwtRole $v) -eq 'anon') { $null } else { "ce n'est pas une clé publique (sb_publishable_ ou JWT anon)" } }
  }
  'TRAVEL_SUPABASE_SECRET_KEY' = @{
    Aide  = "Supabase > Project Settings > API Keys > Secret key (sb_secret_...) ou service_role (legacy)"
    Check = { param($v) if ($v -match '^sb_secret_' -or (Get-JwtRole $v) -eq 'service_role') { $null } else { "ce n'est pas une clé serveur (sb_secret_ ou JWT service_role)" } }
  }
  'TRAVEL_SUPABASE_DB_URL' = @{
    Aide  = "Supabase > bouton Connect > Session pooler > URI, avec le mot de passe de la base à la place de [YOUR-PASSWORD]"
    Check = { param($v) if ($v -match '^postgres(ql)?://' -and $v -match 'supabase\.(com|co)' -and $v -notmatch '\[YOUR-PASSWORD\]') { $null } else { "URI postgresql://... de Supabase attendue, mot de passe renseigné" } }
  }
  'TRAVEL_STRIPE_SECRET_KEY' = @{
    Aide  = "Stripe (compte L.A Dream Travel, mode test) > Développeurs > Clés API > Clé secrète (sk_test_...)"
    Check = { param($v) if ($v -match '^(sk|rk)_live_') { "CLÉ LIVE REFUSÉE : utilisez la clé de test" } elseif ($v -match '^(sk|rk)_test_') { $null } else { "format attendu : sk_test_..." } }
  }
  'TRAVEL_DUFFEL_ACCESS_TOKEN' = @{
    Aide  = "Duffel > mode test > Developers > Access tokens (duffel_test_...)"
    Check = { param($v) if ($v -match '^duffel_live_') { "JETON LIVE REFUSÉ : utilisez le jeton de test" } elseif ($v -match '^duffel_test_') { $null } else { "format attendu : duffel_test_..." } }
  }
}

Write-Host ""
Write-Host "Variables du projet L.A Dream Travel (valeurs jamais affichées)" -ForegroundColor Cyan
foreach ($name in $vars.Keys) {
  $cur = [Environment]::GetEnvironmentVariable($name, 'User')
  if ([string]::IsNullOrEmpty($cur)) { $state = 'absente' ; $color = 'Yellow' }
  else {
    $err = & $vars[$name].Check $cur
    if ($err) { $state = "présente mais invalide ($err)" ; $color = 'Red' } else { $state = 'présente et valide' ; $color = 'Green' }
  }
  Write-Host ("  {0,-34} {1}" -f $name, $state) -ForegroundColor $color
}
if ($Status) { return }

if ($DbPassword) {
  $url = [Environment]::GetEnvironmentVariable('TRAVEL_SUPABASE_URL', 'User')
  if ($url -notmatch '^https://([a-z0-9]{20})\.supabase\.co/?$') { Write-Host "  TRAVEL_SUPABASE_URL doit d'abord être renseignée." -ForegroundColor Red ; return }
  $ref = $Matches[1]
  if ($PoolerHost -notmatch '^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$') { Write-Host "  -PoolerHost attendu : aws-N-<région>.pooler.supabase.com (Supabase > Connect > Session pooler)." -ForegroundColor Red ; return }
  Write-Host ""
  Write-Host "Mot de passe de la base Supabase ($ref)" -ForegroundColor Cyan
  Write-Host "  Celui choisi à la création du projet. Oublié ? Supabase > Database > Settings > Reset database password."
  $secure = Read-Host "  Mot de passe (masqué, Entrée pour annuler)" -AsSecureString
  $plain = (New-Object System.Net.NetworkCredential('', $secure)).Password
  if ([string]::IsNullOrEmpty($plain)) { Write-Host "  Inchangé." ; return }
  $uri = "postgresql://postgres.${ref}:$([Uri]::EscapeDataString($plain))@${PoolerHost}:5432/postgres"
  [Environment]::SetEnvironmentVariable('TRAVEL_SUPABASE_DB_URL', $uri, 'User')
  $plain = $null ; $uri = $null
  Write-Host "  TRAVEL_SUPABASE_DB_URL enregistrée." -ForegroundColor Green
  return
}

foreach ($name in $vars.Keys) {
  $cur = [Environment]::GetEnvironmentVariable($name, 'User')
  $valid = -not [string]::IsNullOrEmpty($cur) -and -not (& $vars[$name].Check $cur)
  if ($valid -and -not $All) { continue }

  Write-Host ""
  Write-Host $name -ForegroundColor Cyan
  Write-Host ("  " + $vars[$name].Aide)
  while ($true) {
    $secure = Read-Host "  Valeur (masquée, Entrée pour passer)" -AsSecureString
    $plain = (New-Object System.Net.NetworkCredential('', $secure)).Password.Trim()
    if ([string]::IsNullOrEmpty($plain)) { Write-Host "  Inchangée." ; break }
    $err = & $vars[$name].Check $plain
    if ($err) { Write-Host "  Refusée : $err" -ForegroundColor Red ; continue }
    [Environment]::SetEnvironmentVariable($name, $plain, 'User')
    Write-Host "  Enregistrée." -ForegroundColor Green
    break
  }
  $plain = $null
}

Write-Host ""
Write-Host "Terminé. Les terminaux déjà ouverts gardent les anciennes valeurs : ouvrez-en un nouveau." -ForegroundColor Cyan
