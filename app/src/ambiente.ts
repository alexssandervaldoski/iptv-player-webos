export const EH_WEBOS =
  import.meta.env.MODE !== "firetv" && /Web0S|webOS|SmartTV|LG Media Center/i.test(navigator.userAgent);
