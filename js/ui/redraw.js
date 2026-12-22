// Asking for a redraw. app.js says what gets drawn, so the cards never import each other for it.

const painters = { screen() {}, review() {}, footer() {} };
export const setPainters = (p) => Object.assign(painters, p);
// Everything, the month in review only, or the line at the foot.
export const render = () => painters.screen();
export const renderReview = () => painters.review();
export const renderFooter = () => painters.footer();
