declare module 'redux-persist/lib/storage' {
  import type { WebStorage } from 'redux-persist'

  const storage: WebStorage
  export default storage
}