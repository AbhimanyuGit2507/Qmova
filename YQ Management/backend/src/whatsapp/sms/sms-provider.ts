/** Contract an SMS supplier implements. Add a supplier by adding one class. */
export interface SmsProvider {
  readonly name: string;
  /** False when its environment settings are missing. */
  isConfigured(): boolean;
  send(message: {
    to: string; // digits with country code
    body: string;
    reference: string;
  }): Promise<SmsSendResult>;
  /** Checks the delivery report really came from the supplier. */
  verifyCallback(
    url: string,
    params: Record<string, string>,
    signature?: string,
  ): boolean;
  parseCallback(params: Record<string, string>): SmsStatusUpdate | null;
}

export interface SmsSendResult {
  success: boolean;
  providerMessageId?: string;
  errorCode?: string;
  /** Plain-language reason. */
  error?: string;
}

export interface SmsStatusUpdate {
  providerMessageId: string;
  status: 'SENT' | 'DELIVERED' | 'FAILED';
  errorCode?: string;
  error?: string;
}
