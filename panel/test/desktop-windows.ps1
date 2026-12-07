$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/../windows/workspace.ps1" -Unattended
$fixture = Join-Path $env:RUNNER_TEMP 'agent-window-fixture.ps1'
@'
Add-Type -AssemblyName System.Windows.Forms
$form = New-Object Windows.Forms.Form
$form.Text = 'Agent Lab CI fixture'
[void]$form.ShowDialog()
'@ | Set-Content $fixture
$child = Start-Process powershell.exe -ArgumentList "-NoProfile -STA -File `"$fixture`"" -PassThru
try {
    Write-Host 'Showing workspace and discovering fixture'
    $form.Show()
    for ($i=0; $i -lt 40; $i++) {
        $entry = [AgentWindows]::List() | Where-Object { $_.ProcessId -eq $child.Id -and $_.Title -eq 'Agent Lab CI fixture' }
        if ($entry) { break }
        Start-Sleep -Milliseconds 250
    }
    if (!$entry) { throw 'Fixture window missing' }
    Refresh-Picker
    $picker.SelectedItem = $picker.Items | Where-Object { $_.Handle -eq $entry.Handle }
    $fixtureHandle = $entry.Handle
    Write-Host 'Adding fixture as an independent window'
    $bar.Controls[2].PerformClick()
    if ($items.Count -ne 1 -or $items[0].Entry.Handle -ne $fixtureHandle) { throw 'Add window button failed' }
    if ($items[0].Dock) { throw 'Independent add changed the window parent' }
    if (-not ([AgentWindows]::List() | Where-Object { $_.Handle -eq $fixtureHandle })) {
        throw 'Independent window disappeared from the desktop'
    }
    if ($picker.Items | Where-Object { $_.Handle -eq $fixtureHandle }) {
        throw 'Managed window was still offered for a duplicate add'
    }
    $form.Width = 950
    [Windows.Forms.Application]::DoEvents()
    Write-Host 'Restoring fixture on workspace close'
    $form.Close()
    if ($items.Count -ne 0) { throw 'Closing workspace did not detach window' }
    if (-not ([AgentWindows]::List() | Where-Object { $_.Handle -eq $fixtureHandle })) { throw 'Window was lost on workspace close' }
} finally {
    if (!$child.HasExited) { Stop-Process -Id $child.Id }
    if ($form) { $form.Dispose() }
}
