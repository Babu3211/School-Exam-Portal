// Put into the module pages by hosting/build-release.mjs. A module page opened by its own address (an old bookmark,
// a new tab) goes to the same page inside the portal, with its menu. Inside the portal's own frame nothing changes.
import {portalPageURL} from './academic-workspace-route.mjs';
const to=window.top===window.self?portalPageURL(location.href):null;
if(to)location.replace(to);else document.documentElement.classList.add('inside');
