import { Coords, type PageDimensions, type Point, type Rect } from './src/services/coords';

function runCoordsTest() {
  console.log('📐 [3.1 TEST] Testing Coords System (Round-Trip Accuracy & Rotations)...');

  const testCases: { name: string; page: PageDimensions; scales: number[] }[] = [
    {
      name: 'Standard A4 0°',
      page: { width: 595, height: 842, rotation: 0 },
      scales: [1.0, 1.5, 0.75, 2.0],
    },
    {
      name: 'Rotated 90° Clockwise',
      page: { width: 595, height: 842, rotation: 90 },
      scales: [1.0, 1.25, 0.6],
    },
    {
      name: 'Rotated 180°',
      page: { width: 595, height: 842, rotation: 180 },
      scales: [1.0, 2.2],
    },
    {
      name: 'Rotated 270° Clockwise',
      page: { width: 595, height: 842, rotation: 270 },
      scales: [1.0, 1.8],
    },
    {
      name: 'Non-zero origin CropBox 90° (Shifted)',
      page: {
        width: 600,
        height: 800,
        rotation: 90,
        cropBox: { x1: 50, y1: 80, x2: 550, y2: 780 },
      },
      scales: [1.0, 1.5],
    },
    {
      name: 'Non-zero origin CropBox 270° (Shifted)',
      page: {
        width: 600,
        height: 800,
        rotation: 270,
        cropBox: { x1: 40, y1: 60, x2: 580, y2: 760 },
      },
      scales: [1.0, 2.0],
    },
  ];

  let totalTests = 0;
  let passedTests = 0;
  let maxErrorSeen = 0;

  for (const tc of testCases) {
    for (const scale of tc.scales) {
      const visualSize = Coords.getVisualPageSize(tc.page, scale);

      // Generate grid of test points across the visual page
      const testPoints: Point[] = [
        { x: 10, y: 10 },
        { x: visualSize.width / 2, y: visualSize.height / 2 },
        { x: visualSize.width - 20, y: visualSize.height - 30 },
        { x: 123.45, y: 345.67 },
      ];

      for (const pt of testPoints) {
        totalTests++;
        // 1. UI -> PDF
        const pdfPt = Coords.uiToPdf(pt, tc.page, scale);
        // 2. PDF -> UI
        const roundTripPt = Coords.pdfToUi(pdfPt, tc.page, scale);

        const errX = Math.abs(pt.x - roundTripPt.x);
        const errY = Math.abs(pt.y - roundTripPt.y);
        const totalErr = Math.max(errX, errY);
        maxErrorSeen = Math.max(maxErrorSeen, totalErr);

        if (totalErr < 0.001) {
          passedTests++;
        } else {
          console.error(
            `❌ FAILED point test: ${tc.name} @ scale ${scale}: orig=(${pt.x}, ${pt.y}) -> roundTrip=(${roundTripPt.x}, ${roundTripPt.y}), err=${totalErr}`
          );
        }
      }

      // Test Rect conversions
      const testRect: Rect = { x: 50, y: 60, width: 140, height: 80 };
      totalTests++;
      const pdfRect = Coords.uiRectToPdf(testRect, tc.page, scale);
      const roundTripRect = Coords.pdfRectToUi(pdfRect, tc.page, scale);

      const rErr = Math.max(
        Math.abs(testRect.x - roundTripRect.x),
        Math.abs(testRect.y - roundTripRect.y),
        Math.abs(testRect.width - roundTripRect.width),
        Math.abs(testRect.height - roundTripRect.height)
      );
      maxErrorSeen = Math.max(maxErrorSeen, rErr);

      if (rErr < 0.001) {
        passedTests++;
      } else {
        console.error(`❌ FAILED rect test: ${tc.name} @ scale ${scale}, err=${rErr}`);
      }
    }
  }

  console.log(`\n======================================================`);
  console.log(`📊 Coords Unit Test Results:`);
  console.log(`   Total test cases: ${totalTests}`);
  console.log(`   Passed: ${passedTests} / ${totalTests}`);
  console.log(`   Max round-trip error observed: ${maxErrorSeen.toFixed(6)} pt (Required: < 0.5pt)`);
  console.log(`======================================================\n`);

  if (passedTests === totalTests && maxErrorSeen < 0.5) {
    console.log('✅ 3.1 HỆ TỌA ĐỘ: PASS 100%!');
  } else {
    console.error('❌ 3.1 HỆ TỌA ĐỘ: FAILED!');
    process.exit(1);
  }
}

runCoordsTest();
