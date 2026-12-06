// dsh-sidebar-md-comments · Host half
//
// Every behaviour lives in the Web page (client.js): the viewer is registered
// into dsh-better-sidebar's own file-viewer registry, and the comments are kept
// in the browser's localStorage. The Host half only has to exist so the bundle
// patch can insert a plugin row.
export const name = 'dsh-sidebar-md-comments'
export const inject = []
export function apply() {}
