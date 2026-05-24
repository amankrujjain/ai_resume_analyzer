declare module 'mammoth' {
  interface ConversionResult {
    value: string;
    messages: unknown[];
  }
  interface ConversionOptions {
    buffer?: Buffer;
    path?: string;
  }
  export function extractRawText(options: ConversionOptions): Promise<ConversionResult>;
  export function convertToHtml(options: ConversionOptions): Promise<ConversionResult>;
}
