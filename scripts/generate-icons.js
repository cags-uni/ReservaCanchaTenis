import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.join(__dirname, '..', 'public', 'icons');

// Icon sizes to generate
const sizes = [72, 96, 128, 144, 152, 192, 384, 512];

// Read the base SVG
const svgPath = path.join(iconsDir, 'icon-512x512.svg');
let svgBuffer = fs.readFileSync(svgPath);

async function generateIcons() {
  console.log('Generating PNG icons from SVG...\n');

  // Generate standard PWA icon sizes
  for (const size of sizes) {
    const inputPath = path.join(iconsDir, `icon-${size}x${size}.svg`);
    
    // Check if source SVG exists, fall back to 512
    const sourceSvg = fs.existsSync(inputPath) ? inputPath : svgPath;
    const sourceBuffer = fs.readFileSync(sourceSvg);
    
    const outputPath = path.join(iconsDir, `icon-${size}x${size}.png`);
    
    await sharp(sourceBuffer)
      .resize(size, size)
      .png()
      .toFile(outputPath);
    
    console.log(`Created: icon-${size}x${size}.png`);
  }

  // Generate favicon.ico with multiple sizes (16, 32, 48)
  console.log('\nGenerating favicon.ico...');
  
  const faviconSizes = [16, 32, 48];
  const faviconBuffers = await Promise.all(
    faviconSizes.map(async (size) => {
      return sharp(svgBuffer)
        .resize(size, size)
        .png()
        .toBuffer();
    })
  );

  // Create a multi-size ICO file using sharp
  // Note: For true ICO format, we'd need a specialized library
  // For now, we'll use the 32x32 PNG as the primary favicon
  await sharp(svgBuffer)
    .resize(32, 32)
    .png()
    .toFile(path.join(iconsDir, 'favicon-32x32.png'));
  
  await sharp(svgBuffer)
    .resize(16, 16)
    .png()
    .toFile(path.join(iconsDir, 'favicon-16x16.png'));
  
  // Copy 32x32 as favicon.ico (browsers can read PNG-based ICO)
  fs.copyFileSync(
    path.join(iconsDir, 'favicon-32x32.png'),
    path.join(iconsDir, 'favicon.ico')
  );
  
  console.log('Created: favicon.ico, favicon-32x32.png, favicon-16x16.png');

  // Generate apple-touch-icon.png (180x180)
  console.log('\nGenerating apple-touch-icon.png...');
  await sharp(svgBuffer)
    .resize(180, 180)
    .png()
    .toFile(path.join(iconsDir, 'apple-touch-icon.png'));
  console.log('Created: apple-touch-icon.png (180x180)');

  // Generate maskable-icon.png (512x512 with safe area padding)
  // Maskable icons should have padding so the icon doesn't get cut on different mask shapes
  console.log('\nGenerating maskable-icon.png...');
  
  // Create a larger canvas with padding for maskable icon
  const safeAreaSize = 512;
  const padding = 64; // 12.5% padding on each side
  
  // SVG with padding guide (safe area shown)
  const paddedSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${safeAreaSize} ${safeAreaSize}" width="${safeAreaSize}" height="${safeAreaSize}">
      <rect width="${safeAreaSize}" height="${safeAreaSize}" fill="transparent"/>
      <rect x="${padding}" y="${padding}" width="${safeAreaSize - padding * 2}" height="${safeAreaSize - padding * 2}" fill="#FFFFFF" rx="32"/>
      <circle cx="${safeAreaSize / 2}" cy="${safeAreaSize / 2 - 20}" r="70" fill="#2D5A27"/>
      <rect x="${safeAreaSize / 2 - 20}" y="${safeAreaSize / 2 - 40}" width="40" height="40" fill="#FFFFFF"/>
      <path d="M${safeAreaSize / 2} ${safeAreaSize / 2 + 20} L${safeAreaSize / 2 + 120} ${safeAreaSize / 2 + 120}" stroke="#2D5A27" stroke-width="6"/>
      <path d="M${safeAreaSize / 2} ${safeAreaSize / 2 + 20} L${safeAreaSize / 2 - 120} ${safeAreaSize / 2 + 120}" stroke="#2D5A27" stroke-width="6"/>
    </svg>
  `;
  
  await sharp(Buffer.from(paddedSvg))
    .resize(512, 512)
    .png()
    .toFile(path.join(iconsDir, 'maskable-icon.png'));
  
  console.log('Created: maskable-icon.png (512x512 with safe area)');

  // Update manifest.json to reference PNG icons instead of SVG
  console.log('\nUpdating manifest.json with PNG icons...');
  const manifestPath = path.join(__dirname, '..', 'public', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  
  // Update icons to use PNG with proper purpose
  manifest.icons = sizes.map(size => ({
    src: `/icons/icon-${size}x${size}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose: size >= 192 ? 'any maskable' : 'any'
  }));
  
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log('Updated manifest.json with PNG icon references');

  // Update index.html with icon links
  console.log('\nUpdating index.html with icon links...');
  const indexPath = path.join(__dirname, '..', 'index.html');
  let indexHtml = fs.readFileSync(indexPath, 'utf-8');
  
  // Add icon links to head
  const iconLinks = `
    <link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32x32.png">
    <link rel="icon" type="image/png" sizes="16x16" href="/icons/favicon-16x16.png">
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
    <link rel="mask-icon" href="/icons/maskable-icon.png" color="#2D5A27">
    <link rel="manifest" href="/manifest.webmanifest">`;
  
  // Insert after theme-color meta
  indexHtml = indexHtml.replace(
    /(<meta name="theme-color" content="#2D5A27" \/>)/,
    `$1\n    ${iconLinks.trim()}`
  );
  
  fs.writeFileSync(indexPath, indexHtml);
  console.log('Updated index.html with icon links');

  console.log('\n✅ All icons generated successfully!');
}

generateIcons().catch(console.error);