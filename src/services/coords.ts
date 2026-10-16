export interface PageDimensions {
  width: number;
  height: number;
  rotation?: number; // 0, 90, 180, 270
  cropBox?: { x1: number; y1: number; x2: number; y2: number };
  mediaBox?: { x1: number; y1: number; x2: number; y2: number };
  userUnit?: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Coords: The SINGLE SOURCE OF TRUTH for coordinate conversions between
 * UI coordinates (CSS px, top-left origin, zoom scale) and PDF coordinates (Points, bottom-left origin, rotation, cropBox).
 */
export class Coords {
  /**
   * Convert UI Point (CSS px, top-left origin) to PDF Point (Points 72dpi, bottom-left origin)
   */
  public static uiToPdf(
    uiPoint: Point,
    page: PageDimensions,
    scale: number = 1.0
  ): Point {
    const rot = ((page.rotation || 0) % 360 + 360) % 360;
    const userUnit = page.userUnit || 1.0;
    const crop = page.cropBox || page.mediaBox || {
      x1: 0,
      y1: 0,
      x2: page.width,
      y2: page.height,
    };

    const cropW = Math.abs(crop.x2 - crop.x1);
    const cropH = Math.abs(crop.y2 - crop.y1);

    // Unscale from screen zoom
    const sx = uiPoint.x / scale;
    const sy = uiPoint.y / scale;

    let normX = 0;
    let normY = 0;

    switch (rot) {
      case 0:
        normX = sx;
        normY = cropH - sy;
        break;
      case 90:
        // Clockwise 90 deg: screen width is cropH, screen height is cropW
        normX = cropW - sy;
        normY = cropH - sx;
        break;
      case 180:
        normX = cropW - sx;
        normY = sy;
        break;
      case 270:
        // Clockwise 270 deg: screen width is cropH, screen height is cropW
        normX = sy;
        normY = sx;
        break;
    }

    return {
      x: crop.x1 + normX / userUnit,
      y: crop.y1 + normY / userUnit,
    };
  }

  /**
   * Convert PDF Point (Points 72dpi, bottom-left origin) to UI Point (CSS px, top-left origin)
   */
  public static pdfToUi(
    pdfPoint: Point,
    page: PageDimensions,
    scale: number = 1.0
  ): Point {
    const rot = ((page.rotation || 0) % 360 + 360) % 360;
    const userUnit = page.userUnit || 1.0;
    const crop = page.cropBox || page.mediaBox || {
      x1: 0,
      y1: 0,
      x2: page.width,
      y2: page.height,
    };

    const cropW = Math.abs(crop.x2 - crop.x1);
    const cropH = Math.abs(crop.y2 - crop.y1);

    const normX = (pdfPoint.x - crop.x1) * userUnit;
    const normY = (pdfPoint.y - crop.y1) * userUnit;

    let sx = 0;
    let sy = 0;

    switch (rot) {
      case 0:
        sx = normX;
        sy = cropH - normY;
        break;
      case 90:
        sx = cropH - normY;
        sy = cropW - normX;
        break;
      case 180:
        sx = cropW - normX;
        sy = normY;
        break;
      case 270:
        sx = normY;
        sy = normX;
        break;
    }

    return {
      x: sx * scale,
      y: sy * scale,
    };
  }

  /**
   * Convert UI Rect to PDF Rect
   */
  public static uiRectToPdf(
    uiRect: Rect,
    page: PageDimensions,
    scale: number = 1.0
  ): Rect {
    // Convert two opposing diagonal corners
    const p1 = this.uiToPdf({ x: uiRect.x, y: uiRect.y }, page, scale);
    const p2 = this.uiToPdf(
      { x: uiRect.x + uiRect.width, y: uiRect.y + uiRect.height },
      page,
      scale
    );

    const minX = Math.min(p1.x, p2.x);
    const minY = Math.min(p1.y, p2.y);
    const maxX = Math.max(p1.x, p2.x);
    const maxY = Math.max(p1.y, p2.y);

    return {
      x: minX,
      y: minY,
      width: Math.max(0.1, maxX - minX),
      height: Math.max(0.1, maxY - minY),
    };
  }

  /**
   * Convert PDF Rect to UI Rect
   */
  public static pdfRectToUi(
    pdfRect: Rect,
    page: PageDimensions,
    scale: number = 1.0
  ): Rect {
    const p1 = this.pdfToUi({ x: pdfRect.x, y: pdfRect.y }, page, scale);
    const p2 = this.pdfToUi(
      { x: pdfRect.x + pdfRect.width, y: pdfRect.y + pdfRect.height },
      page,
      scale
    );

    const minX = Math.min(p1.x, p2.x);
    const minY = Math.min(p1.y, p2.y);
    const maxX = Math.max(p1.x, p2.x);
    const maxY = Math.max(p1.y, p2.y);

    return {
      x: minX,
      y: minY,
      width: Math.max(0.1, maxX - minX),
      height: Math.max(0.1, maxY - minY),
    };
  }

  /**
   * Get the visual viewport dimensions on screen taking rotation and scale into account
   */
  public static getVisualPageSize(
    page: PageDimensions,
    scale: number = 1.0
  ): { width: number; height: number } {
    const rot = ((page.rotation || 0) % 360 + 360) % 360;
    const crop = page.cropBox || page.mediaBox || {
      x1: 0,
      y1: 0,
      x2: page.width,
      y2: page.height,
    };
    const userUnit = page.userUnit || 1.0;
    const cropW = Math.abs(crop.x2 - crop.x1) * userUnit;
    const cropH = Math.abs(crop.y2 - crop.y1) * userUnit;

    if (rot === 90 || rot === 270) {
      return {
        width: cropH * scale,
        height: cropW * scale,
      };
    }
    return {
      width: cropW * scale,
      height: cropH * scale,
    };
  }
}
