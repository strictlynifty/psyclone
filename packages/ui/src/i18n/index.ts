/**
 * Localisation scaffolding — **P6-20**.
 *
 * Externalise chrome strings; locale-aware number/unit formatting; language switcher.
 * English is the shipping locale; additional catalogs are partial stubs that fall
 * back to English per-key (honest residual — not a full translation pass).
 * Canvas remains non-localised for pixel content (Rule 2).
 */

export type LocaleId = 'en' | 'es' | 'fr' | 'de' | 'ja';

export type MessageCatalog = Readonly<Record<string, string>>;

const en: MessageCatalog = {
  'menu.file': 'File',
  'menu.edit': 'Edit',
  'menu.image': 'Image',
  'menu.layer': 'Layer',
  'menu.select': 'Select',
  'menu.filter': 'Filter',
  'menu.view': 'View',
  'menu.window': 'Window',
  'menu.help': 'Help',
  'panel.layers': 'Layers',
  'panel.history': 'History',
  'panel.actions': 'Actions',
  'panel.comps': 'Layer Comps',
  'panel.artboards': 'Artboards',
  'panel.color': 'Color',
  'panel.info': 'Info',
  'panel.navigator': 'Navigator',
  'panel.properties': 'Properties',
  'panel.preferences': 'Preferences',
  'prefs.memory': 'Memory / cache',
  'prefs.language': 'Language',
  'prefs.language.hint': 'Chrome strings only — document pixels are not translated.',
  'proxy.badge': 'Proxy View — viewport at reduced fidelity',
  'proxy.fullRes': 'Render this viewport at full resolution',
  'proxy.mode': 'Proxy Mode',
  'artboard.new': 'New Artboard',
  'artboard.none': 'No artboards. Top-level-only frames with own bounds and background.',
  'artboard.note':
    'Artboards never nest inside artboards. Auto-nest picks the smallest board under the pointer.',
  'artboard.preventNest': 'Prevent auto-nesting',
  'artboard.background': 'Background',
  'artboard.preset': 'Preset…',
  'artboard.layers': 'layer(s)',
  'artboard.bg.white': 'White',
  'artboard.bg.black': 'Black',
  'artboard.bg.transparent': 'Transparent',
  'artboard.bg.custom': 'Custom',
  'comps.new': 'New Comp',
  'comps.update': 'Update',
  'comps.flag.visibility': 'Capture visibility',
  'comps.flag.position': 'Capture position',
  'comps.flag.appearance': 'Capture appearance',
  'comps.note':
    'Export writes image resource 1065 and per-layer cmls together; one without the other is a defect.',
  'actions.record': 'Record',
  'actions.stop': 'Stop',
  'actions.play': 'Play',
  'actions.new': 'New Action',
  'actions.import': 'Import JSON…',
  'actions.export': 'Export JSON',
  'actions.clearSteps': 'Clear steps',
  'actions.delete': 'Delete',
  'actions.current': 'current',
  'actions.noSteps': 'No steps',
  'actions.note':
    'Record captures paint/filter/visibility/opacity/blend (and more). Play uses the same allow-list as Automate ▸ Run Script.',
  'variables.title': 'Variables',
  'variables.add': 'Add variable',
  'variables.apply': 'Apply',
  'variables.exportLayers': 'Export Layers to Files…',
  'variables.bindings': 'Bindings',
  'variables.value': 'Value',
  'variables.removeBinding': 'Remove binding',
  'a11y.mainNav': 'Application menu',
  'a11y.layersPanel': 'Layers',
  'a11y.optionsBar': 'Tool options',
  'a11y.canvas': 'Document canvas',
  'a11y.statusBar': 'Status',
  'a11y.canvasStatement':
    'The image canvas is a visual editing surface. Screen readers announce chrome and document structure (layers, tools, dialogs) but not individual pixels.',
  'common.cancel': 'Cancel',
  'common.ok': 'OK',
  'common.delete': 'Delete',
  'common.name': 'Name',
  'common.run': 'Run',
  'common.close': 'Close',
  'common.continue': 'Continue',
  'filterGallery.category': 'Category',
  'filterGallery.all': 'All',
  'filterGallery.parameter': 'Parameter',
  'filterGallery.hint':
    'Applies to active layer (destructive or smart-filter stack when SO).',
  'filterGallery.apply': 'Apply “{name}”',
  'fonts.missingNote':
    'Original font names are preserved for PSD round-trip. Choose a replacement for display only.',
  'fonts.replace': 'Replace',
  'fonts.replacementPlaceholder': 'Replacement family',
  'history.hint':
    'Undo/Redo restores paint tiles only (Ctrl+Z / Ctrl+Shift+Z). Does not rewrite layer names, blend modes, or structure. Empty stack: status only. Snapshots pin full paint-host workspace bytes (P3-26).',
  'history.paintUndo': 'Paint undo',
  'history.statesAria': 'Paint history states',
  'history.noUndo': 'No undo states',
  'history.makeSnapshot': 'Make Snapshot',
  'history.journalCp': 'Journal CP',
  'history.recover': 'Recover',
  'history.journal': 'Journal',
  'history.commits': 'commit(s)',
  'history.needsRecovery': 'needs recovery',
  'history.clean': 'clean/empty',
  'history.pinsAria': 'Pinned snapshots',
  'history.noPins': 'No pinned snapshots yet.',
  'history.restoreTitle': 'Restore this snapshot',
  'preflight.title': 'Export to PSD',
  'preflight.intro':
    'The following will be invalidated or only preserved (not authored):',
  'preflight.clean': 'No invalidations — safe structural export.',
  'preflight.exportAnyway': 'Export anyway',
  'preflight.msg.pixelPaint':
    "Pixel edits invalidate the Photoshop composite and this layer's stored channel data.",
  'preflight.msg.layerStructure':
    'Structural layer changes may drop unmodelled layer metadata.',
  'preflight.msg.blendParams':
    'Blend/opacity changes invalidate the stored composite.',
  'preflight.msg.typeEdit':
    'Type edits invalidate EngineData; Photoshop will re-render text.',
  'preflight.msg.vectorEdit':
    'Vector path edits invalidate vector mask payloads.',
  'preflight.msg.smartObjectReplace':
    'Replacing smart-object content invalidates smart filters.',
  'preflight.msg.colourProfile':
    'Profile convert invalidates proofing setup and composite.',
  'indexed.hint':
    'Destructive quantise of the active layer. Adaptive builds a palette from image colours; Custom edits the colour table below.',
  'indexed.colors': 'Colors',
  'indexed.palette': 'Palette',
  'indexed.adaptive': 'Adaptive (from image)',
  'indexed.gray': 'Exact gray ramp',
  'indexed.custom': 'Custom table',
  'indexed.dither': 'Dither',
  'indexed.ditherNone': 'None (nearest)',
  'indexed.ditherFs': 'Diffusion (Floyd–Steinberg)',
  'indexed.colorTable': 'Colour table',
  'bitmap.hint': 'Destructive 1-bit conversion of the active layer.',
  'bitmap.method': 'Method',
  'bitmap.methodThreshold': '50% Threshold',
  'bitmap.methodBayer': 'Ordered dither (Bayer 4×4)',
  'bitmap.methodHalftone': 'Halftone screen (round dots)',
  'bitmap.threshold': 'Threshold / bias',
  'dialog.liquify': 'Liquify',
  'dialog.blurGallery': 'Blur Gallery',
  'dialog.selectAndMask': 'Select and Mask',
  'liquify.noFace': 'No Face tool',
  'liquify.meshDirty': 'mesh dirty',
  'liquify.meshClean': 'identity mesh',
  'liquify.toolsAria': 'Liquify tools',
  'liquify.padAria': 'Liquify brush pad',
  'liquify.size': 'Size',
  'liquify.density': 'Density',
  'liquify.pressure': 'Pressure',
  'liquify.reconstructAll': 'Reconstruct All',
  'blurGallery.typesAria': 'Blur types',
  'blurGallery.radius': 'Blur radius',
  'sam.toolsAria': 'Select and Mask tools',
  'sam.refineAria': 'Refine edge',
  'sam.grow': 'Grow',
  'sam.sample': 'Sample',
  'sam.feather': 'Feather',
  'sam.decontaminate': 'Decontaminate',
  'sam.view': 'View',
  'sam.viewOnion': 'Onion skin',
  'sam.viewWhite': 'On white',
  'sam.viewBlack': 'On black',
  'sam.viewBw': 'Black & white',
  'sam.viewOverlay': 'Overlay',
  'sam.refineEdge': 'Refine Edge',
  'sam.deconColours': 'Decontaminate Colours',
  'colourRange.hint':
    'Preview is grayscale coverage (white = selected). Apply writes the real selection mask via core.',
  'colourRange.fuzziness': 'Fuzziness',
  'colourRange.preset': 'Preset',
  'colourRange.sampledFg': 'Sampled Colors (FG)',
  'colourRange.invert': 'Invert',
  'colourRange.localized': 'Localized Clusters',
  'colourRange.range': 'Range',
  'dialog.layerStyle': 'Layer Style',
  'layerStyle.enabled': 'Enabled',
  'layerStyle.show': 'Show',
  'layerStyle.visibility': 'visibility',
  'layerStyle.merge': 'Add to existing effects (multi-effect stack)',
  'layerStyle.clearHint':
    'Uncheck Enabled and OK to clear the style on the active layer. Menu: Layer ▸ Layer Style ▸ Copy / Paste / Clear.',
  'layerStyle.globalLight': 'Global Light',
  'layerStyle.applyGlobalLight': 'Apply Global Light',
  'touch.searchMenu': 'Search menu',
  'a11y.layersList': 'Layers',
  'a11y.channelsList': 'Channels',
  'a11y.pathsList': 'Paths',
  'a11y.smartFiltersList': 'Smart filters',
  'a11y.closeRadial': 'Close radial menu',
  'a11y.hex': 'Hex',
  'a11y.zoomPercent': 'Zoom percent',
  'navigator.panHint': 'Click or drag to pan the view.',
  'prefs.memoryAria': 'Memory and cache',
  'prefs.scratchAria': 'Scratch disks',
  'prefs.scratchTitle': 'Scratch disks',
  'prefs.scratchPrimary': 'Primary',
  'prefs.scratchMakePrimary': 'Make primary',
  'common.yes': 'Yes',
  'common.no': 'No',
  'color.swapFgBg': 'Swap FG/BG (X)',
  'color.defaultBw': 'Default black/white (D)',
  'props.noLayer': 'No active layer',
  'props.layerHeading': 'Layer',
  'props.kind': 'Kind',
  'props.opacity': 'Opacity',
  'props.fill': 'Fill',
  'props.blend': 'Blend',
  'props.visible': 'Visible',
  'props.lock': 'Lock',
  'props.clip': 'Clip',
  'props.maskDens': 'Mask dens',
  'props.typeHeading': 'Type',
  'props.family': 'Family',
  'props.size': 'Size',
  'info.document': 'Document',
  'info.size': 'Size',
  'info.mode': 'Mode',
  'info.profile': 'Profile',
  'info.active': 'Active',
  'info.zoom': 'Zoom',
  'info.title': 'Title',
  'info.untitled': 'Untitled',
  'info.pointer': 'Pointer',
  'info.samplers': 'Colour Samplers',
  'info.samplersHint':
    'Colour Sampler tool · Eyedropper+Shift · max {max}',
  'info.addAtPointer': 'Add at pointer',
  'info.noSamplers': 'No samplers',
  'hist.hint': 'Bins only in UI · refresh on edit',
  'hist.uncached': 'uncached',
  'hist.sourceTitle': 'Histogram source',
  'hist.entireImage': 'Entire Image',
  'hist.activeLayer': 'Active Layer',
  'hist.cacheTitle': 'Cache level (higher = faster, approximate)',
  'hist.cache0': 'Cache 0 (full)',
  'hist.cache1': 'Cache 1 (½)',
  'hist.cache2': 'Cache 2 (¼)',
  'hist.cache3': 'Cache 3 (⅛)',
  'hist.refresh': 'Refresh',
  'hist.mean': 'Mean',
  'hist.median': 'Median',
  'hist.stdDev': 'StdDev',
  'hist.range': 'Range',
  'hist.colors': 'Colors',
  'hist.luminosity': 'Luminosity',
  'hist.red': 'Red',
  'hist.green': 'Green',
  'hist.blue': 'Blue',
  'hist.alpha': 'Alpha',
  'hist.offline': 'Paint host offline',
  'hist.noLayerPixels': 'No active layer pixels',
  'hist.noComposite': 'No composite pixels',
  'patterns.heading': 'Patterns',
  'patterns.hint':
    'Edit ▸ Define Pattern stores a tile (≤256px edge). Fill uses last defined pixel tile.',
  'patterns.define': 'Define…',
  'patterns.fillLast': 'Fill Last',
  'patterns.empty': 'No patterns defined',
  'clone.heading': 'Clone Source',
  'clone.hint': 'Clone Stamp (S): Alt-click sets source. Offset adjusts sample.',
  'clone.toolActive': 'tool active',
  'clone.source': 'Source',
  'clone.noSource': '— (Alt-click)',
  'clone.offsetX': 'Offset X',
  'clone.offsetY': 'Offset Y',
  'clone.showMarker': 'Show source marker (status)',
  'clone.clear': 'Clear Source',
  'clone.cleared': 'Clone source cleared',
  'shape.heading': 'Shape',
  'shape.live': 'Live shape “{name}” {w}×{h}',
  'shape.toolDefaults': 'Tool defaults (no shape layer selected)',
  'shape.kind': 'Kind',
  'shape.rect': 'Rectangle',
  'shape.ellipse': 'Ellipse',
  'shape.polygon': 'Polygon',
  'shape.line': 'Line',
  'shape.fill': 'Fill',
  'shape.stroke': 'Stroke',
  'shape.width': 'Width',
  'shape.apply': 'Apply',
  'shape.rebake': 'Apply & re-bake',
  'batch.source': 'Source',
  'batch.destination': 'Destination',
  'batch.action': 'Action',
  'batch.fileNaming': 'File naming',
  'ip.sourceFolder': 'Source folder',
  'ip.saveAsJpeg': 'Save as JPEG',
  'ip.quality': 'Quality',
  'recovery.dismiss': 'Continue without restore',
  'recovery.restore': 'Restore checkpoint',
  'recovery.noCheckpoint': 'No checkpoint',
  'recovery.afterCheckpoint': 'After checkpoint',
  'cmd.palette.placeholder': 'Type a command…',
  'cmd.palette.empty': 'No matching commands',
  'cmd.file.new': 'New…',
  'cmd.file.open': 'Open…',
  'cmd.file.save': 'Save',
  'cmd.file.saveAs': 'Save As…',
  'cmd.file.exportAs': 'Export As…',
  'cmd.file.exportPsd': 'Export as PSD…',
  'cmd.file.exit': 'Exit',
  'help.humanRequired': 'Human-required gates…',
  'cmd.palette': 'Command Palette…',
  'cmd.edit.undo': 'Undo',
  'cmd.edit.redo': 'Redo',
  'cmd.edit.cut': 'Cut',
  'cmd.edit.copy': 'Copy',
  'cmd.edit.paste': 'Paste',
  'cmd.layer.new': 'New Layer',
  'cmd.layer.duplicate': 'Duplicate Layer',
  'cmd.layer.delete': 'Delete Layer',
  'cmd.layer.newArtboard': 'Artboard…',
  'cmd.image.modeIndexed': 'Indexed Color…',
  'cmd.image.modeBitmap': 'Bitmap…',
  'cmd.select.all': 'All',
  'cmd.select.deselect': 'Deselect',
  'cmd.view.zoomIn': 'Zoom In',
  'cmd.view.zoomOut': 'Zoom Out',
  'cmd.view.fit': 'Fit on Screen',
  'cmd.view.rulers': 'Rulers',
  'cmd.view.extras': 'Extras',
  'cmd.view.guides': 'Guides',
  'cmd.view.grid': 'Grid',
  'cmd.view.snap': 'Snap',
  'cmd.view.newGuide': 'New Guide…',
  'cmd.view.newGuideLayout': 'New Guide Layout…',
  'cmd.view.lockGuides': 'Lock Guides',
  'cmd.view.clearGuides': 'Clear Guides',
  'cmd.view.perfHud': 'Performance HUD',
  'cmd.edit.copyMerged': 'Copy Merged',
  'cmd.edit.freeTransform': 'Free Transform',
  'cmd.edit.flipLayerH': 'Flip Layer Horizontal',
  'cmd.edit.flipLayerV': 'Flip Layer Vertical',
  'cmd.edit.rotateLayer90CW': 'Rotate Layer 90° Clockwise',
  'cmd.edit.rotateLayer90CCW': 'Rotate Layer 90° Counter Clockwise',
  'cmd.image.imageSize': 'Image Size…',
  'cmd.image.canvasSize': 'Canvas Size…',
  'cmd.image.trim': 'Trim…',
  'cmd.image.flipH': 'Flip Horizontal',
  'cmd.image.flipV': 'Flip Vertical',
  'cmd.layer.viaCopy': 'Layer via Copy',
  'cmd.layer.viaCut': 'Layer via Cut',
  'cmd.layer.mergeDown': 'Merge Down',
  'cmd.layer.mergeVisible': 'Merge Visible',
  'cmd.layer.stampVisible': 'Stamp Visible',
  'cmd.layer.opacity': 'Layer Opacity…',
  'cmd.layer.fillOpacity': 'Layer Fill Opacity…',
  'cmd.select.inverse': 'Inverse',
  'cmd.filter.gaussianBlur': 'Gaussian Blur…',
  'cmd.filter.unsharpMask': 'Unsharp Mask…',
  'cmd.help.about': 'About Psyclone',
  'cmd.help.help': 'Psyclone Help',
  'status.ready': 'Ready',
  'tool.move': 'Move',
  'tool.brush': 'Brush',
  'tool.eraser': 'Eraser',
  'tool.hand': 'Hand',
  'tool.zoom': 'Zoom',
  'a11y.tools': 'Tools',
  'a11y.zoomIn': 'Zoom in',
  'a11y.zoomOut': 'Zoom out',
  'a11y.zoomReset': 'Reset zoom',
  'a11y.fgColor': 'Foreground colour',
  'a11y.bgColor': 'Background colour',
  'a11y.brushSize': 'Size',
  'a11y.brushHardness': 'Hardness',
  'a11y.opacity': 'Opacity',
  'a11y.flow': 'Flow',
  'a11y.tolerance': 'Tolerance',
  'a11y.contiguous': 'Contiguous',
  'a11y.antiAlias': 'Anti-alias',
  'a11y.sampleAllLayers': 'Sample All Layers',
  'a11y.typeFamily': 'Type family',
  'a11y.typeSize': 'Type size',
  'a11y.autoSelect': 'Auto-Select Layer',
  'a11y.typeSeed': 'Type seed text',
  'a11y.artboardPreset': 'New artboard preset',
  'a11y.marqueeStyle': 'Marquee style',
  'a11y.magicEraserTolerance': 'Magic Eraser tolerance',
  'a11y.wandTolerance': 'Wand tolerance',
  'a11y.wandSampleSize': 'Wand sample size',
  'a11y.eyedropperSample': 'Eyedropper sample size',
  'a11y.touchMenu': 'Menu',
  'a11y.appMenu': 'Application menu',
  'a11y.resizePanelGroups': 'Resize panel groups',
  'dialog.levels': 'Levels',
  'dialog.brightnessContrast': 'Brightness/Contrast',
  'dialog.curves': 'Curves',
  'dialog.exposure': 'Exposure',
  'dialog.hueSat': 'Hue/Saturation',
  'dialog.shadowsHighlights': 'Shadows/Highlights',
  'dialog.colorBalance': 'Color Balance',
  'dialog.smartSharpen': 'Smart Sharpen',
  'dialog.replaceColor': 'Replace Color',
  'dialog.photoFilter': 'Photo Filter',
  'dialog.vibrance': 'Vibrance',
  'dialog.blackWhite': 'Black and White',
  'dialog.channelMixer': 'Channel Mixer',
  'dialog.selectiveColor': 'Selective Color',
  'dialog.surfaceBlur': 'Surface Blur',
  'dialog.motionBlur': 'Motion Blur',
  'dialog.unsharpMask': 'Unsharp Mask',
  'dialog.offset': 'Offset',
  'dialog.gradientMap': 'Gradient Map',
  'dialog.customFilter': 'Custom Filter',
  'dialog.addNoise': 'Add Noise',
  'dialog.batch': 'Batch',
  'dialog.imageProcessor': 'Image Processor',
  'dialog.filterGallery': 'Filter Gallery',
  'dialog.colourRange': 'Color Range',
  'dialog.indexedColor': 'Indexed Color',
  'dialog.bitmap': 'Bitmap',
  'dialog.missingFonts': 'Missing fonts',
  'dialog.psdPreflight': 'PSD export preflight',
};

/** Spanish stub — high-visibility chrome only. */
const es: MessageCatalog = {
  'menu.file': 'Archivo',
  'menu.edit': 'Editar',
  'menu.image': 'Imagen',
  'menu.layer': 'Capa',
  'menu.view': 'Vista',
  'menu.window': 'Ventana',
  'panel.layers': 'Capas',
  'panel.history': 'Historia',
  'panel.actions': 'Acciones',
  'panel.comps': 'Composiciones',
  'panel.artboards': 'Mesas de trabajo',
  'panel.color': 'Color',
  'panel.preferences': 'Preferencias',
  'prefs.language': 'Idioma',
  'artboard.new': 'Nueva mesa de trabajo',
  'cmd.file.new': 'Nuevo…',
  'cmd.file.open': 'Abrir…',
  'cmd.file.save': 'Guardar',
  'cmd.file.saveAs': 'Guardar como…',
  'cmd.file.exportAs': 'Exportar como…',
  'cmd.file.exit': 'Salir',
  'cmd.edit.undo': 'Deshacer',
  'cmd.edit.redo': 'Rehacer',
  'cmd.edit.cut': 'Cortar',
  'cmd.edit.copy': 'Copiar',
  'cmd.edit.paste': 'Pegar',
  'cmd.layer.new': 'Nueva capa',
  'cmd.layer.duplicate': 'Duplicar capa',
  'cmd.layer.delete': 'Eliminar capa',
  'cmd.select.all': 'Todo',
  'cmd.select.deselect': 'Deseleccionar',
  'cmd.view.zoomIn': 'Acercar',
  'cmd.view.zoomOut': 'Alejar',
  'cmd.view.fit': 'Ajustar a pantalla',
  'tool.move': 'Mover',
  'tool.brush': 'Pincel',
  'common.cancel': 'Cancelar',
  'common.ok': 'Aceptar',
  'common.delete': 'Eliminar',
  'common.name': 'Nombre',
  'common.run': 'Ejecutar',
  'batch.source': 'Origen',
  'batch.destination': 'Destino',
  'batch.action': 'Acción',
  'dialog.batch': 'Lote',
  'dialog.imageProcessor': 'Procesador de imágenes',
  'recovery.dismiss': 'Continuar sin restaurar',
  'recovery.restore': 'Restaurar punto de control',
  'cmd.palette.placeholder': 'Escriba un comando…',
  'cmd.palette.empty': 'Sin comandos coincidentes',
  'actions.record': 'Grabar',
  'actions.stop': 'Detener',
  'actions.play': 'Reproducir',
  'actions.new': 'Nueva acción',
  'actions.import': 'Importar JSON…',
  'actions.export': 'Exportar JSON',
  'actions.clearSteps': 'Borrar pasos',
  'actions.delete': 'Eliminar',
  'actions.current': 'actual',
  'actions.noSteps': 'Sin pasos',
  'variables.value': 'Valor',
  'variables.removeBinding': 'Quitar enlace',
};

/** French stub. */
const fr: MessageCatalog = {
  'menu.file': 'Fichier',
  'menu.edit': 'Édition',
  'menu.image': 'Image',
  'menu.layer': 'Calque',
  'menu.view': 'Affichage',
  'menu.window': 'Fenêtre',
  'panel.layers': 'Calques',
  'panel.history': 'Historique',
  'panel.actions': 'Actions',
  'panel.comps': 'Compositions de calques',
  'panel.artboards': 'Plans de travail',
  'panel.color': 'Couleur',
  'panel.preferences': 'Préférences',
  'prefs.language': 'Langue',
  'artboard.new': 'Nouveau plan de travail',
  'common.cancel': 'Annuler',
  'common.ok': 'OK',
  'common.delete': 'Supprimer',
  'common.name': 'Nom',
  'common.run': 'Exécuter',
  'dialog.batch': 'Traitement par lots',
  'dialog.imageProcessor': 'Processeur d’images',
  'actions.record': 'Enregistrer',
  'actions.stop': 'Arrêter',
  'actions.play': 'Lire',
  'actions.new': 'Nouvelle action',
  'actions.import': 'Importer JSON…',
  'actions.export': 'Exporter JSON',
  'actions.clearSteps': 'Effacer les étapes',
  'actions.delete': 'Supprimer',
  'actions.current': 'actuelle',
  'actions.noSteps': 'Aucune étape',
  'variables.value': 'Valeur',
  'variables.removeBinding': 'Supprimer la liaison',
};

/** German stub. */
const de: MessageCatalog = {
  'menu.file': 'Datei',
  'menu.edit': 'Bearbeiten',
  'menu.image': 'Bild',
  'menu.layer': 'Ebene',
  'menu.view': 'Ansicht',
  'menu.window': 'Fenster',
  'panel.layers': 'Ebenen',
  'panel.history': 'Protokoll',
  'panel.actions': 'Aktionen',
  'panel.comps': 'Ebenenkompositionen',
  'panel.artboards': 'Zeichenflächen',
  'prefs.language': 'Sprache',
  'artboard.new': 'Neue Zeichenfläche',
  'common.cancel': 'Abbrechen',
  'common.ok': 'OK',
  'common.delete': 'Löschen',
  'common.name': 'Name',
  'common.run': 'Ausführen',
  'dialog.batch': 'Stapelverarbeitung',
  'dialog.imageProcessor': 'Bildprozessor',
  'actions.record': 'Aufzeichnen',
  'actions.stop': 'Stopp',
  'actions.play': 'Wiedergeben',
  'actions.new': 'Neue Aktion',
  'actions.import': 'JSON importieren…',
  'actions.export': 'JSON exportieren',
  'actions.clearSteps': 'Schritte löschen',
  'actions.delete': 'Löschen',
  'actions.current': 'aktuell',
  'actions.noSteps': 'Keine Schritte',
  'variables.value': 'Wert',
  'variables.removeBinding': 'Bindung entfernen',
};

/** Japanese stub. */
const ja: MessageCatalog = {
  'menu.file': 'ファイル',
  'menu.edit': '編集',
  'menu.image': 'イメージ',
  'menu.layer': 'レイヤー',
  'menu.view': '表示',
  'menu.window': 'ウィンドウ',
  'panel.layers': 'レイヤー',
  'panel.history': 'ヒストリー',
  'panel.actions': 'アクション',
  'panel.comps': 'レイヤーカンプ',
  'panel.artboards': 'アートボード',
  'prefs.language': '言語',
  'artboard.new': '新規アートボード',
  'common.cancel': 'キャンセル',
  'common.ok': 'OK',
  'common.delete': '削除',
  'common.name': '名前',
  'common.run': '実行',
  'dialog.batch': 'バッチ',
  'dialog.imageProcessor': '画像プロセッサー',
  'actions.record': '記録',
  'actions.stop': '停止',
  'actions.play': '再生',
  'actions.new': '新規アクション',
  'actions.import': 'JSONを読み込み…',
  'actions.export': 'JSONを書き出し',
  'actions.clearSteps': 'ステップをクリア',
  'actions.delete': '削除',
  'actions.current': '現在',
  'actions.noSteps': 'ステップなし',
  'variables.value': '値',
  'variables.removeBinding': 'バインディングを削除',
};

const catalogs: Readonly<Record<LocaleId, MessageCatalog>> = {
  en,
  es,
  fr,
  de,
  ja,
};

export const SUPPORTED_LOCALES: readonly {
  id: LocaleId;
  label: string;
}[] = [
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
  { id: 'fr', label: 'Français' },
  { id: 'de', label: 'Deutsch' },
  { id: 'ja', label: '日本語' },
];

const STORAGE_KEY = 'psy.locale';

let locale: LocaleId = 'en';

function isLocaleId(v: string): v is LocaleId {
  return v === 'en' || v === 'es' || v === 'fr' || v === 'de' || v === 'ja';
}

/** Load persisted locale (or browser language prefix) once at boot. */
export function initLocale(): LocaleId {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (saved && isLocaleId(saved)) {
      locale = saved;
      return locale;
    }
  } catch {
    /* private mode */
  }
  try {
    const nav = globalThis.navigator?.language?.slice(0, 2) ?? 'en';
    if (isLocaleId(nav)) locale = nav;
  } catch {
    /* */
  }
  return locale;
}

export function getLocale(): LocaleId {
  return locale;
}

export function setLocale(l: string): LocaleId {
  locale = isLocaleId(l) && catalogs[l] ? l : 'en';
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, locale);
  } catch {
    /* */
  }
  globalThis.dispatchEvent(
    new CustomEvent('psy:locale-changed', { detail: { locale } }),
  );
  return locale;
}

/**
 * Translate `key`. Falls back to English then the raw key.
 * Interpolation: `t('x', { n: 3 })` replaces `{n}` in the string.
 */
export function t(
  key: string,
  vars?: Readonly<Record<string, string | number>>,
): string {
  let s = catalogs[locale]?.[key] ?? catalogs.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.split(`{${k}}`).join(String(v));
    }
  }
  return s;
}

export function formatNumber(
  n: number,
  opts?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(locale, opts).format(n);
}

/** Format a document/unit value for status chrome (px, %, etc.). */
export function formatUnit(
  n: number,
  unit: 'px' | '%' | 'deg' | 'in' | 'mm' | 'cm',
  fractionDigits = 0,
): string {
  const num = formatNumber(n, {
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
  });
  return `${num} ${unit}`;
}

/** Keys present in English catalog (for completeness audits). */
export function englishKeys(): readonly string[] {
  return Object.keys(en);
}

/** Coverage of current locale vs English (0–1). */
export function catalogCoverage(loc: LocaleId = locale): number {
  const keys = Object.keys(en);
  if (keys.length === 0) return 1;
  if (loc === 'en') return 1;
  const cat = catalogs[loc];
  let hit = 0;
  for (const k of keys) if (cat[k]) hit += 1;
  return hit / keys.length;
}
