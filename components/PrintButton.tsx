"use client";
export const PrintButton = () => (
  <button
    className="btn quiet slim"
    onClick={() => {
      document.querySelectorAll("details.more").forEach((d) => d.setAttribute("open", ""));
      print();
    }}
  >
    Print or save as PDF
  </button>
);
