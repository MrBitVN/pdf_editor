declare module 'mupdf' {
  const content: any;
  export default content;
}

declare module '@hyzyla/pdfium' {
  const content: any;
  export default content;
}

declare module 'pako' {
  export function inflate(data: Uint8Array | ArrayBuffer): Uint8Array;
  export function deflate(data: Uint8Array | ArrayBuffer | string): Uint8Array;
}
