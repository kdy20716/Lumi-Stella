/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** 게임 서버(Socket.io) 주소. 예: https://161-33-52-143.sslip.io (Oracle Cloud) */
  readonly VITE_SERVER_URL?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
