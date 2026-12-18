import ePub from 'epubjs';
import JSZip from 'jszip';
import type {BookRecord} from '../types/library';

export interface ParsedEpubResult {
  book: BookRecord;
  buffer: ArrayBuffer;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read cover image'));
    reader.readAsDataURL(blob);
  });
}

export async function validateAndParseEpub(
  fileName: string,
  buffer: ArrayBuffer,
  category = 'General',
): Promise<ParsedEpubResult> {
  if (!buffer || buffer.byteLength < 64) {
    throw new Error('File is empty or too small to be a valid EPUB archive.');
  }

  // Check ZIP magic signature PK\x03\x04
  const header = new Uint8Array(buffer.slice(0, 4));
  if (header[0] !== 0x50 || header[1] !== 0x4b || header[2] !== 0x03 || header[3] !== 0x04) {
    throw new Error('Invalid archive header. Only standard .epub (ZIP) packages are supported.');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('Corrupted ZIP container inside EPUB file.');
  }

  const containerEntry = zip.file('META-INF/container.xml');
  if (!containerEntry) {
    throw new Error('Missing META-INF/container.xml inside EPUB package.');
  }

  const containerXml = await containerEntry.async('text');
  const opfMatch = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
  if (!opfMatch || !zip.file(opfMatch[1])) {
    throw new Error('OPF package document referenced by container.xml was not found.');
  }

  const bookInstance = ePub(buffer);
  try {
    await bookInstance.ready;
    const metadata = await bookInstance.loaded.metadata;
    const spine = await bookInstance.loaded.spine;

    let coverDataUrl: string | null = null;
    try {
      const coverUrl = await bookInstance.coverUrl();
      if (coverUrl) {
        const response = await fetch(coverUrl);
        if (response.ok) {
          const blob = await response.blob();
          coverDataUrl = await blobToDataUrl(blob);
        }
        if (coverUrl.startsWith('blob:')) {
          URL.revokeObjectURL(coverUrl);
        }
      }
    } catch {
      coverDataUrl = null;
    }

    const fallbackTitle = fileName.replace(/\.epub$/i, '').replace(/[_-]+/g, ' ').trim();
    const title = metadata?.title?.trim() || fallbackTitle || 'Untitled Edition';
    const author = metadata?.creator?.trim() || 'Unknown Author';
    const language = metadata?.language?.trim() || 'en';
    const publisher = metadata?.publisher?.trim() || 'Independent Edition';
    const description = (metadata?.description || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const spineItems = (spine as unknown as {spineItems?: unknown[]})?.spineItems;
    const spineCount = Array.isArray(spineItems) ? spineItems.length : 1;

    const record: BookRecord = {
      id: crypto.randomUUID(),
      title,
      author,
      language,
      publisher,
      description,
      category: category || (language.toLowerCase().startsWith('my') ? 'Myanmar' : 'Literature'),
      collections: [],
      favorite: false,
      fileSize: buffer.byteLength,
      fileName,
      coverDataUrl,
      spineCount,
      addedAt: Date.now(),
      lastOpenedAt: null,
      completed: false,
      completedAt: null,
    };

    return {book: record, buffer};
  } finally {
    try {
      bookInstance.destroy();
    } catch {
      // ignore cleanup error
    }
  }
}

/**
 * Generates a real, valid EPUB 3 archive containing bilingual English & Myanmar
 * literary passages so first-time users can immediately verify EPUB rendering,
 * Myanmar Unicode shaping, bookmarks, highlights, search, and TTS narration.
 */
export async function createBilingualStarterEpub(): Promise<ParsedEpubResult> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', {compression: 'STORE'});
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );

  const coverSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900">
  <rect width="600" height="900" fill="#0B533C"/>
  <rect x="36" y="36" width="528" height="828" fill="none" stroke="#D8B254" stroke-width="4" opacity="0.65"/>
  <text x="300" y="320" text-anchor="middle" font-family="Georgia, serif" font-size="44" fill="#FBFBF8" font-weight="bold">THUTA'S</text>
  <text x="300" y="382" text-anchor="middle" font-family="Georgia, serif" font-size="44" fill="#D8B254" font-weight="bold">SANCTUARY</text>
  <line x1="200" y1="430" x2="400" y2="430" stroke="#D8B254" stroke-width="2"/>
  <text x="300" y="490" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#D8E8DF">Bilingual Reader Edition</text>
  <text x="300" y="540" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#D8B254">မြန်မာ · English</text>
</svg>`;
  zip.file('OEBPS/cover.svg', coverSvg);

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en">
<head><title>Table of Contents</title></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Contents</h1>
    <ol>
      <li><a href="chapter1.xhtml">Chapter 1: The Quiet Emerald Library</a></li>
      <li><a href="chapter2.xhtml">အခန်း (၂) - စာပေနှင့် အသံ၏ ခရီးစဉ်</a></li>
      <li><a href="chapter3.xhtml">Chapter 3: Offline Typography &amp; Voice Notes</a></li>
    </ol>
  </nav>
</body>
</html>`,
  );

  zip.file(
    'OEBPS/chapter1.xhtml',
    `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head><title>Chapter 1: The Quiet Emerald Library</title></head>
<body>
  <h1>Chapter 1: The Quiet Emerald Library</h1>
  <p>Welcome to THUTA'S LIBRARY. Every book you import stays completely private inside your device's local storage, ready for quiet offline reading on a morning train or late into the evening.</p>
  <p>A thoughtfully crafted reading room never rushes you. You can adjust margins, line spacing, and font weight, or switch smoothly between daylight paper, deep forest dark mode, and pure AMOLED black.</p>
  <p>Select any sentence while reading to highlight memorable lines in emerald or gold, attach personal reflections, or ask the speech engine to read the chapter aloud while you rest your eyes.</p>
</body>
</html>`,
  );

  zip.file(
    'OEBPS/chapter2.xhtml',
    `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="my">
<head><title>အခန်း (၂) - စာပေနှင့် အသံ၏ ခရီးစဉ်</title></head>
<body>
  <h1>အခန်း (၂) - စာပေနှင့် အသံ၏ ခရီးစဉ်</h1>
  <p>မင်္ဂလာပါ။ သုတစာကြည့်တိုက်မှ ကြိုဆိုပါသည်။ မြန်မာယူနီကုဒ် စာလုံးပုံစံများကို ကြည်လင်ပြတ်သားစွာ ဖတ်ရှုနိုင်ရန် Noto Sans Myanmar နှင့် Padauk ဖောင့်များကို ထည့်သွင်းပေးထားပါသည်။</p>
  <p>စာအုပ်တစ်အုပ်ကို ဖတ်ရှုနေစဉ် အသံထွက်စာဖတ်စနစ်ဖြင့် နားထောင်လိုပါက နားထောင်ရန် ခလုတ်ကို နှိပ်၍ အမြန်နှုန်းနှင့် အိပ်ချိန်တိုင်းမာကို စိတ်ကြိုက်သတ်မှတ်နိုင်ပါသည်။</p>
  <p>Android စက်များပေါ်တွင် Nara Voice Engine ဖြင့် အင်တာနက်မလိုဘဲ Shoon, Thazin, Ko Banyar နှင့် Htet Myat အသံများဖြင့် မြန်မာစာပေများကို သဘာဝကျကျ နားဆင်နိုင်မည် ဖြစ်ပါသည်။</p>
</body>
</html>`,
  );

  zip.file(
    'OEBPS/chapter3.xhtml',
    `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head><title>Chapter 3: Offline Typography &amp; Voice Notes</title></head>
<body>
  <h1>Chapter 3: Offline Typography &amp; Voice Notes</h1>
  <p>In 2026, personal digital libraries belong to their readers. Whether you study classical Burmese literature, technical manuals, or contemporary essays, your reading progress and annotations remain yours to export at any time.</p>
  <p>Try opening the Search panel to locate phrases across chapters, set a 15-minute sleep timer in the Audio tab, or import your own custom TTF or OTF typeface from Settings.</p>
</body>
</html>`,
  );

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:thuta-library-starter-v1</dc:identifier>
    <dc:title>The Quiet Emerald Library (Bilingual Edition)</dc:title>
    <dc:creator>Thuta Editorial</dc:creator>
    <dc:language>my</dc:language>
    <dc:publisher>THUTA'S LIBRARY</dc:publisher>
    <dc:description>A bilingual English and Myanmar Unicode starter edition demonstrating EPUB rendering, typography controls, search, highlights, and offline audio narration.</dc:description>
    <meta name="cover" content="cover-img"/>
  </metadata>
  <manifest>
    <item id="cover-img" href="cover.svg" media-type="image/svg+xml" properties="cover-image"/>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="c1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="chapter2.xhtml" media-type="application/xhtml+xml"/>
    <item id="c3" href="chapter3.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="c1"/>
    <itemref idref="c2"/>
    <itemref idref="c3"/>
  </spine>
</package>`,
  );

  const uint8 = await zip.generateAsync({type: 'uint8array', compression: 'DEFLATE'});
  const buffer = uint8.buffer.slice(uint8.byteOffset, uint8.byteOffset + uint8.byteLength) as ArrayBuffer;
  return validateAndParseEpub('the-quiet-emerald-library.epub', buffer, 'Bilingual Guide');
}
