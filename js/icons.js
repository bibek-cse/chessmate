// Line icons (24 × 24), drawn for this app.
const D = {
  puzzle: 'M10 4.5a2 2 0 1 1 4 0V6h4a1 1 0 0 1 1 1v3.5h-1.2a2 2 0 1 0 0 4H19V19a1 1 0 0 1-1 1h-3.6v-1.2a2 2 0 1 0-4 0V20H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4z',
  play: 'M12 3.5a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4M9 9.9h6M10.5 10c0 3.5-1 5.5-3 7.5h9c-2-2-3-4-3-7.5M6 20.5h12',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  close: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', first: 'M18 5l-7 7 7 7M7 5v14', last: 'M6 5l7 7-7 7M17 5v14',
  run: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', flip: 'M8 4v16M8 20l-4-4M8 20l4-4M16 20V4M16 4l-4 4M16 4l4 4',
  undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 0 1 5 5v1', guide: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4', evalbar: 'M6 20V10M12 20V4M18 20v-7',
  clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', out: 'M9 5H5v14h14v-4M13 4h7v7M20 4l-9 9',
};
export const I = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${D[n]}"/></svg>`;
