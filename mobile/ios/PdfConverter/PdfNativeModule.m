#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE(PdfNativeModule, RCTEventEmitter)

RCT_EXTERN_METHOD(
  renderPdfToImages:(NSString *)pdfPath
  format:(NSString *)format
  quality:(nonnull NSNumber *)quality
  resolver:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

RCT_EXTERN_METHOD(
  compressPdf:(NSString *)pdfPath
  qualityLevel:(NSString *)qualityLevel
  resolver:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

RCT_EXTERN_METHOD(
  printHtmlToPdf:(NSString *)htmlContent
  outputFilename:(NSString *)outputFilename
  resolver:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

RCT_EXTERN_METHOD(
  cancelCurrentJob:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

@end

@interface RCT_EXTERN_MODULE(FolderWatcherManager, NSObject)

RCT_EXTERN_METHOD(
  scheduleBackgroundWatch:(NSString *)folderUri
  intervalMinutes:(nonnull NSNumber *)intervalMinutes
  resolver:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

RCT_EXTERN_METHOD(
  cancelBackgroundWatch:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

@end
