interface ImportMetaEnv {
  /**
   * The beta reading sharing service's address. When a build leaves it
   * unset, the app never contacts any service and shows no sharing prompts.
   */
  readonly VITE_SHARING_SERVICE_URL?: string;
}
