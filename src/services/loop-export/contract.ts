export type DeliveryResult =
  | { ok: true; downloaded?: boolean }
  | { ok: false; message: string };
