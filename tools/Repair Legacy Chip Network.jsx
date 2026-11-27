/* Run on a composition made by Chip Network Generator before v0.4.
   Restores interior pads hidden behind package bodies. Timing is untouched. */
(function () {
  var comp = app.project && app.project.activeItem;
  if (!(comp instanceof CompItem)) { alert('Open the chip network composition first.'); return; }
  if (comp.comment.indexOf('CNG primitive order v2') !== -1) { alert('This composition already has the corrected chip order.'); return; }
  var changed = 0;
  app.beginUndoGroup('Restore chip interiors');
  try {
    for (var i = 1; i <= comp.numLayers; i++) {
      var layer = comp.layer(i);
      if (layer.name.indexOf('Chips') !== 0 || layer.name.indexOf('generation') === -1) continue;
      var root = layer.property('ADBE Root Vectors Group');
      if (!root) continue;
      for (var j = 1; j <= root.numProperties; j++) {
        var chip = root.property(j);
        if (chip.matchName !== 'ADBE Vector Group' || chip.name.indexOf('Chip ') !== 0) continue;
        var shapes = chip.property('ADBE Vectors Group');
        for (var k = 2; k <= shapes.numProperties; k++) shapes.property(k).moveTo(1);
        changed++;
      }
    }
    if (changed) comp.comment += '\nCNG primitive order v2';
    alert('Restored interiors on ' + changed + ' chips. Animation timing is unchanged.');
  } catch (e) { alert('Chip repair: ' + e.toString()); }
  finally { app.endUndoGroup(); }
})();
