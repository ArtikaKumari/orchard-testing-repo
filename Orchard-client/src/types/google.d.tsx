interface Window {
  gapi: {
    load: (api: string, callback: () => void) => void
  }
  google: {
    picker: {
      PickerBuilder: new () => any
      DocsView: new () => any
      Feature: {
        MULTISELECT_ENABLED: string
        SUPPORT_DRIVES: string
      }
      Action: {
        PICKED: string
        CANCEL: string
      }
    }
  }
}