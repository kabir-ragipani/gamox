/** Vendor globals loaded via <script> tags (PeerJS, QR Code Generator). */
declare const Peer: any;
declare const qrcode: any;
interface Window {
  __gamox: any;
  __gamoxHome: any;
  __gamoxCtrl: any;
  __lightning: any;
  __lightningHome: any;
  __lightningCtrl: any;
  __setInput: (steer: number, throttle: number, brake: number) => void;
  __press: (action: string) => void;
  __panel: { open: () => void; close: () => void; isOpen: () => boolean };
}
