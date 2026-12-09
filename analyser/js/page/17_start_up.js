/*==============================================================================
 * PAGE SCRIPT: start-up
 * Opens the first tab (showTab) and asks every view to redraw whenever the data or
 * the settings change (dash.onData(render)).
 ==============================================================================*/
showTab(tab, false);
dash.onData(render);
