param([switch]$Unattended)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -Path (Join-Path $PSScriptRoot 'AgentWindows.cs') -ReferencedAssemblies System.Drawing
if ($Unattended) {
    [Windows.Forms.Application]::SetUnhandledExceptionMode([Windows.Forms.UnhandledExceptionMode]::ThrowException)
}
[Windows.Forms.Application]::EnableVisualStyles()
# Mixed hosting must be active when the first native handle is created.
$previousHosting = [AgentWindows]::EnableMixedDpiHosting()
$form = New-Object Windows.Forms.Form
$form.Text = 'Agent Lab | Windows 窗口工作台'
$form.Width = 1200
$form.Height = 760
$bar = New-Object Windows.Forms.FlowLayoutPanel
$bar.Dock = 'Top'
$bar.Height = 40
$picker = New-Object Windows.Forms.ComboBox
$picker.DropDownStyle = 'DropDownList'
$picker.Width = 350
$bar.Controls.Add($picker)
function Add-Button($label, $action) {
    $button = New-Object Windows.Forms.Button
    $button.Text = $label
    $button.AutoSize = $true
    $button.Add_Click($action)
    $bar.Controls.Add($button)
}
$grid = New-Object Windows.Forms.TableLayoutPanel
$grid.Dock = 'Fill'
$items = New-Object System.Collections.ArrayList
function Refresh-Picker {
    $picker.Items.Clear()
    foreach ($entry in [AgentWindows]::List()) { [void]$picker.Items.Add($entry) }
    if ($picker.Items.Count) { $picker.SelectedIndex = 0 }
}
function Arrange {
    $grid.SuspendLayout()
    $grid.ColumnStyles.Clear()
    $grid.RowStyles.Clear()
    $cols = [Math]::Min(2,[Math]::Max(1,$items.Count))
    $rows = [Math]::Max(1,[Math]::Ceiling($items.Count / $cols))
    $grid.ColumnCount = $cols
    $grid.RowCount = $rows
    for ($i=0; $i -lt $cols; $i++) { [void]$grid.ColumnStyles.Add([Windows.Forms.ColumnStyle]::new('Percent',100/$cols)) }
    for ($i=0; $i -lt $rows; $i++) { [void]$grid.RowStyles.Add([Windows.Forms.RowStyle]::new('Percent',100/$rows)) }
    for ($i=0; $i -lt $items.Count; $i++) {
        $grid.SetCellPosition($items[$i].Box,[Windows.Forms.TableLayoutPanelCellPosition]::new($i % $cols,[Math]::Floor($i / $cols)))
    }
    $grid.ResumeLayout()
}
function Remove-ItemPane($item) {
    $item.Dock.Release()
    $items.Remove($item)
    $grid.Controls.Remove($item.Box)
    $item.Box.Dispose()
    Arrange
    Refresh-Picker
}
Add-Button '刷新列表' { Refresh-Picker }
Add-Button '添加选中窗口' {
    $entry = $picker.SelectedItem
    if (!$entry) { return }
    $box = New-Object Windows.Forms.GroupBox
    $box.Text = $entry.Title
    $box.Dock = 'Fill'
    $view = New-Object Windows.Forms.Panel
    $view.Dock = 'Fill'
    $release = New-Object Windows.Forms.Button
    $release.Text = '移回桌面'
    $release.Dock = 'Bottom'
    $box.Controls.Add($view)
    $box.Controls.Add($release)
    try {
        $previousHosting = [AgentWindows]::EnableMixedDpiHosting()
        $previousDpi = [AgentWindows]::UseWindowDpi($entry.Handle)
        try {
            $grid.Controls.Add($box)
            $hostHandle = $view.Handle
        } finally {
            [AgentWindows]::RestoreThreadDpi($previousDpi)
            [AgentWindows]::RestoreDpiHosting($previousHosting)
        }
        $dock = [AgentWindows+Dock]::new($entry,$hostHandle)
    }
    catch {
        $grid.Controls.Remove($box)
        $box.Dispose()
        if ($Unattended) { throw }
        [void][Windows.Forms.MessageBox]::Show('此窗口未能嵌入。请确认应用与工作台权限相同，或使用「切换到窗口」。' + [Environment]::NewLine + $_.Exception.GetBaseException().Message)
        Refresh-Picker
        return
    }
    $item = @{ Dock=$dock; Box=$box }
    [void]$items.Add($item)
    $view.Tag = $dock
    $view.Add_Resize({ param($sender,$eventArgs) $sender.Tag.Fit($sender.ClientSize.Width,$sender.ClientSize.Height) })
    $release.Tag = $item
    $release.Add_Click({ param($sender,$eventArgs) Remove-ItemPane $sender.Tag })
    Arrange
    $dock.Fit($view.ClientSize.Width,$view.ClientSize.Height)
    Refresh-Picker
}
Add-Button '切换到窗口' { if ($picker.SelectedItem) { [void][AgentWindows]::SetForegroundWindow($picker.SelectedItem.Handle) } }
$form.Controls.Add($grid)
$form.Controls.Add($bar)
[void]$form.Handle
[AgentWindows]::RestoreDpiHosting($previousHosting)
$form.Add_Shown({ Refresh-Picker })
$form.Add_FormClosing({
    param($sender,$eventArgs)
    foreach ($item in @($items.ToArray())) {
        try { Remove-ItemPane $item }
        catch { if ($Unattended) { throw }; $eventArgs.Cancel=$true; [void][Windows.Forms.MessageBox]::Show($_.Exception.Message); break }
    }
})
if ($MyInvocation.InvocationName -ne '.') { [void]$form.ShowDialog() }
