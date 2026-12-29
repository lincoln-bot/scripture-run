// Chromium WebView does not expose the Android sharesheet through Web Share.
if (window.ScriptureShare) {
  navigator.canShare = ({ files }) =>
    !files || (files.length === 1 && files[0].type === "image/png");
  navigator.share = async ({ text = "", url = "", files }) => {
    let png = "";
    if (files?.length) {
      const reader = new FileReader();
      png = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(files[0]);
      });
    }
    if (!ScriptureShare.send([text, url].join("\n"), png))
      throw Error("Cannot share card");
  };
}
