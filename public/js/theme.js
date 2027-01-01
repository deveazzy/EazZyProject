(function () {
  var root = document.documentElement, theme = "light", lang = "id";
  try {
    var q = new URLSearchParams(location.search).get("lang");
    var st = localStorage.getItem("eaz-theme"), sl = localStorage.getItem("eaz-lang");
    if (st === "dark" || st === "light") theme = st;
    else if (matchMedia && matchMedia("(prefers-color-scheme: dark)").matches) theme = "dark";
    if (q === "en" || q === "id") lang = q;
    else if (sl === "en" || sl === "id") lang = sl;
  } catch (e) {}
  root.setAttribute("data-theme", theme);
  root.classList.toggle("dark", theme === "dark");
  root.setAttribute("lang", lang);
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", theme === "dark" ? "#020617" : "#ffffff");
})();
