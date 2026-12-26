import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHybridMediaMetadataDoc,
  classifyStorageUploadFailure,
  computeLightweightFileFingerprint,
  detectStorageSourceFromUrl,
  isBase64DataUrl,
  validateAndNormalizeExternalUrl,
} from './hybridMediaEngine';

test('validateAndNormalizeExternalUrl accepts valid HTTPS URLs and converts share links', () => {
  const driveImg = validateAndNormalizeExternalUrl(
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing',
    { category: 'school_logos', requireImage: true }
  );
  assert.equal(driveImg.valid, true);
  assert.equal(driveImg.provider, 'google_drive');
  assert.equal(driveImg.storageSource, 'external_url');
  assert.equal(driveImg.convertedFromShareLink, true);
  assert.match(driveImg.normalizedUrl ?? '', /^https:\/\/drive\.google\.com\/thumbnail\?id=1AbCdEfGhIjKlMnOpQrStUvWxYz/);

  const drivePdf = validateAndNormalizeExternalUrl(
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view',
    { category: 'certificates' }
  );
  assert.equal(drivePdf.valid, true);
  assert.match(drivePdf.normalizedUrl ?? '', /uc\?export=view&id=/);

  const ghRaw = validateAndNormalizeExternalUrl(
    'https://github.com/org/repo/blob/main/assets/logo.png',
    { requireImage: true }
  );
  assert.equal(ghRaw.valid, true);
  assert.equal(ghRaw.provider, 'github');
  assert.equal(ghRaw.normalizedUrl, 'https://raw.githubusercontent.com/org/repo/main/assets/logo.png');

  const dropbox = validateAndNormalizeExternalUrl(
    'https://www.dropbox.com/s/xyz123/banner.webp?dl=0',
    { requireImage: true }
  );
  assert.equal(dropbox.valid, true);
  assert.equal(dropbox.provider, 'dropbox');
  assert.match(dropbox.normalizedUrl ?? '', /^https:\/\/dl\.dropboxusercontent\.com\//);

  const firebaseUrl = validateAndNormalizeExternalUrl(
    'https://firebasestorage.googleapis.com/v0/b/school-management-apk.firebasestorage.app/o/school_logos%2Fsch1%2Flogo.webp?alt=media'
  );
  assert.equal(firebaseUrl.valid, true);
  assert.equal(firebaseUrl.provider, 'firebase_storage');
  assert.equal(firebaseUrl.storageSource, 'firebase_storage');
});

test('validateAndNormalizeExternalUrl rejects Base64, http://, private hosts, and PDF for image slots', () => {
  assert.equal(isBase64DataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(
    validateAndNormalizeExternalUrl('data:image/png;base64,iVBORw0KGgo=').valid,
    false
  );
  assert.equal(
    validateAndNormalizeExternalUrl('http://example.com/logo.png').valid,
    false
  );
  assert.equal(
    validateAndNormalizeExternalUrl('https://localhost:3000/logo.png').valid,
    false
  );
  assert.equal(
    validateAndNormalizeExternalUrl('https://192.168.1.5/photo.jpg').valid,
    false
  );
  assert.equal(
    validateAndNormalizeExternalUrl('https://example.com/certificate.pdf', { requireImage: true }).valid,
    false
  );
  assert.equal(
    validateAndNormalizeExternalUrl('not a url').valid,
    false
  );
});

test('detectStorageSourceFromUrl distinguishes Firebase Storage, external URLs, and legacy inline data', () => {
  assert.equal(detectStorageSourceFromUrl(''), 'none');
  assert.equal(detectStorageSourceFromUrl('data:image/webp;base64,AAAA'), 'inline_legacy');
  assert.equal(detectStorageSourceFromUrl('media_assets/school_logos_sch1'), 'inline_legacy');
  assert.equal(
    detectStorageSourceFromUrl('https://firebasestorage.googleapis.com/v0/b/app/o/a.webp?alt=media'),
    'firebase_storage'
  );
  assert.equal(
    detectStorageSourceFromUrl('https://res.cloudinary.com/demo/image/upload/sample.jpg'),
    'external_url'
  );
});

test('classifyStorageUploadFailure recommends External URL on bucket/billing errors', () => {
  const bucketErr = classifyStorageUploadFailure(new Error('Firebase Storage: storage/bucket-not-found'));
  assert.equal(bucketErr.isBucketOrBillingUnavailable, true);
  assert.equal(bucketErr.recommendExternalUrl, true);
  assert.equal(bucketErr.errorCode, 'STORAGE_BUCKET_UNAVAILABLE');

  const permErr = classifyStorageUploadFailure(new Error('storage/unauthorized'));
  assert.equal(permErr.isPermissionDenied, true);
  assert.equal(permErr.recommendExternalUrl, true);
  assert.equal(permErr.errorCode, 'STORAGE_PERMISSION_DENIED');
});

test('buildHybridMediaMetadataDoc stores metadata without Base64 data', () => {
  const doc = buildHybridMediaMetadataDoc({
    assetId: 'school_logos_sch1',
    ownerUid: 'uid_admin',
    scopeId: 'sch1',
    schoolId: 'sch1',
    category: 'school_logos',
    storageSource: 'external_url',
    storageProvider: 'cloudinary',
    fileType: 'image',
    mimeType: 'image/webp',
    fileName: 'logo.webp',
    sizeBytes: 0,
    url: 'https://res.cloudinary.com/demo/image/upload/logo.webp',
  });
  assert.equal(doc.storageSource, 'external_url');
  assert.equal(doc.storageProvider, 'cloudinary');
  assert.equal(doc.externalUrl, 'https://res.cloudinary.com/demo/image/upload/logo.webp');
  assert.equal('dataUrl' in doc, false);

  assert.throws(() =>
    buildHybridMediaMetadataDoc({
      assetId: 'bad',
      ownerUid: 'uid_admin',
      scopeId: 'sch1',
      category: 'school_logos',
      storageSource: 'external_url',
      storageProvider: 'external_https',
      fileType: 'image',
      mimeType: 'image/png',
      fileName: 'bad.png',
      url: 'data:image/png;base64,AAAA',
    })
  );
});

test('computeLightweightFileFingerprint detects identical files in same scope', () => {
  const a = computeLightweightFileFingerprint({
    scopeId: 'sch1',
    category: 'school_logos',
    fileName: 'Logo.PNG',
    sizeBytes: 24500,
    lastModified: 1700000000,
  });
  const b = computeLightweightFileFingerprint({
    scopeId: 'sch1',
    category: 'school_logos',
    fileName: 'logo.png',
    sizeBytes: 24500,
    lastModified: 1700000000,
  });
  const c = computeLightweightFileFingerprint({
    scopeId: 'sch2',
    category: 'school_logos',
    fileName: 'logo.png',
    sizeBytes: 24500,
    lastModified: 1700000000,
  });
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('Universal External File URL helpers validate safely, extract filenames, format size, and classify broken links', async () => {
  const {
    classifyLinkProbeResult,
    extractFileNameFromUrl,
    formatOptionalFileSize,
    isSafeExternalHttpUrl,
  } = await import('./hybridMediaEngine');

  assert.equal(isSafeExternalHttpUrl('https://example.com/marksheet.pdf'), true);
  assert.equal(isSafeExternalHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalHttpUrl('http://example.com/marksheet.pdf'), false);
  assert.equal(isSafeExternalHttpUrl('data:application/pdf;base64,AAAA'), false);

  assert.equal(
    extractFileNameFromUrl('https://raw.githubusercontent.com/org/repo/main/docs/TC_2026.pdf', 'fallback.pdf'),
    'TC_2026.pdf'
  );
  assert.equal(
    extractFileNameFromUrl('https://drive.google.com/file/d/1234567890abcdef/view', 'certificate_link'),
    'certificate_link'
  );

  assert.equal(formatOptionalFileSize(0), 'External (0 KB Firebase)');
  assert.equal(formatOptionalFileSize(51200), '50 KB');
  assert.equal(formatOptionalFileSize(2 * 1024 * 1024), '2.00 MB');

  assert.equal(classifyLinkProbeResult({ ok: true, httpStatus: 200 }).status, 'reachable');
  assert.equal(classifyLinkProbeResult({ ok: false, httpStatus: 404 }).status, 'broken');
  const restricted = classifyLinkProbeResult({ ok: false, httpStatus: 403 });
  assert.equal(restricted.status, 'restricted');
  assert.equal(restricted.requiresPermission, true);
  assert.equal(classifyLinkProbeResult({ threwCorsOrNetwork: true }).status, 'cors_unverified');
});

test('Universal URL Compatibility handles Google Photos, OneDrive, Imgur, Drive folders/Docs, Dropbox folders, and blocks unsafe files', async () => {
  const { resolveExternalUrlPresentation } = await import('./hybridMediaEngine');

  // Google Photos share links MUST NOT be treated as direct image URLs
  const gpShort = validateAndNormalizeExternalUrl('https://photos.app.goo.gl/AbCdEf123456', {
    category: 'documents',
  });
  assert.equal(gpShort.valid, true);
  assert.equal(gpShort.provider, 'google_photos');
  assert.equal(gpShort.fileType, 'unknown');
  assert.equal(gpShort.previewMode, 'external_link');
  assert.equal(gpShort.isSharePageOnly, true);

  const gpRejectedImg = validateAndNormalizeExternalUrl('https://photos.google.com/share/AF1QipXYZ123', {
    category: 'profile_photos',
    requireImage: true,
  });
  assert.equal(gpRejectedImg.valid, false);
  assert.equal(gpRejectedImg.provider, 'google_photos');

  // OneDrive short link vs live link
  const oneDriveShort = validateAndNormalizeExternalUrl('https://1drv.ms/b/s!AkTest12345');
  assert.equal(oneDriveShort.valid, true);
  assert.equal(oneDriveShort.provider, 'onedrive');
  assert.equal(oneDriveShort.previewMode, 'external_link');
  assert.equal(oneDriveShort.isSharePageOnly, true);

  const oneDriveLive = validateAndNormalizeExternalUrl('https://onedrive.live.com/view.aspx?resid=123');
  assert.equal(oneDriveLive.valid, true);
  assert.equal(oneDriveLive.provider, 'onedrive');
  assert.match(oneDriveLive.downloadUrl ?? '', /download=1/);

  // Imgur direct vs album
  const imgurExt = validateAndNormalizeExternalUrl('https://imgur.com/abc123.png', { requireImage: true });
  assert.equal(imgurExt.valid, true);
  assert.equal(imgurExt.provider, 'imgur');
  assert.equal(imgurExt.normalizedUrl, 'https://i.imgur.com/abc123.png');
  assert.equal(imgurExt.previewMode, 'direct_image');

  const imgurAlbum = validateAndNormalizeExternalUrl('https://imgur.com/a/MyAlbum');
  assert.equal(imgurAlbum.valid, true);
  assert.equal(imgurAlbum.fileType, 'unknown');
  assert.equal(imgurAlbum.previewMode, 'external_link');
  assert.equal(imgurAlbum.isSharePageOnly, true);

  const imgurAlbumImgSlot = validateAndNormalizeExternalUrl('https://imgur.com/gallery/MyGallery', {
    requireImage: true,
  });
  assert.equal(imgurAlbumImgSlot.valid, false);

  // Google Drive folder vs Google Docs embed preview
  const driveFolder = validateAndNormalizeExternalUrl('https://drive.google.com/drive/folders/1FolderAbCdEf12345');
  assert.equal(driveFolder.valid, true);
  assert.equal(driveFolder.provider, 'google_drive');
  assert.equal(driveFolder.previewMode, 'external_link');
  assert.equal(driveFolder.isSharePageOnly, true);

  const gdoc = validateAndNormalizeExternalUrl('https://docs.google.com/document/d/1DocAbCdEfGhIj12345/edit');
  assert.equal(gdoc.valid, true);
  assert.equal(gdoc.provider, 'google_drive');
  assert.equal(gdoc.previewMode, 'embed_preview');
  assert.match(gdoc.previewUrl ?? '', /\/preview$/);
  assert.match(gdoc.downloadUrl ?? '', /export\?format=pdf$/);

  // Dropbox folder vs single file downloadUrl
  const dbxFolder = validateAndNormalizeExternalUrl('https://www.dropbox.com/scl/fo/abc123/folder?rlkey=xyz');
  assert.equal(dbxFolder.valid, true);
  assert.equal(dbxFolder.previewMode, 'external_link');
  assert.equal(dbxFolder.isSharePageOnly, true);

  const dbxFile = validateAndNormalizeExternalUrl('https://www.dropbox.com/s/xyz123/notice.pdf?dl=0', {
    category: 'documents',
  });
  assert.equal(dbxFile.valid, true);
  assert.match(dbxFile.downloadUrl ?? '', /dl=1/);
  assert.equal(dbxFile.previewMode, 'embed_preview');

  // Block dangerous executables
  assert.equal(validateAndNormalizeExternalUrl('https://example.com/setup.exe').valid, false);
  assert.equal(validateAndNormalizeExternalUrl('https://example.com/payload.bat').valid, false);
  assert.equal(validateAndNormalizeExternalUrl('https://example.com/app.apk').valid, false);

  // Presentation helper returns consistent actions for saved URLs
  const pres = resolveExternalUrlPresentation('https://drive.google.com/uc?export=view&id=1AbCdEfGhIjKlMnOpQrSt');
  assert.equal(pres.valid, true);
  assert.equal(pres.provider, 'google_drive');
  assert.equal(pres.openUrl, 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view');
  assert.equal(pres.previewUrl, 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/preview');
  assert.equal(pres.downloadUrl, 'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrSt');
});


