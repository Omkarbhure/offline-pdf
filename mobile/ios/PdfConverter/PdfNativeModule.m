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
  cancelCurrentJob:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

@end
