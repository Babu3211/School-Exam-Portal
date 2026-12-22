// Canonical Rules = subject manager candidate + public login pictures (School Admin writes only).
import {subjectManagerCandidateRules} from './subject-manager-candidate-rules.mjs';
export const LOGIN_BRANDING_BLOCK=String.raw`      // Login page logo and photos chosen by the School Admin. These two fixed
      // documents alone are readable before sign-in; they hold pictures only.
      match /login_branding/{id} {
        function imageText(value, limit) {
          return value is string && value.size() <= limit
            && (value == '' || value[0:11] == 'data:image/');
        }
        function photoText(photos, i) {
          return photos.size() <= i || (photos[i] is string
            && photos[i].size() > 11 && photos[i].size() <= 140000
            && photos[i][0:11] == 'data:image/');
        }
        function brandingBase(d) {
          return d.schoolId == sid && d.version is int && d.version > 0
            && d.updatedAt == request.time;
        }
        function validBranding(d) {
          return brandingBase(d) && ((id == 'main'
              && d.keys().hasOnly(['schoolId', 'version', 'updatedAt', 'logo', 'banner'])
              && imageText(d.logo, 120000) && imageText(d.banner, 140000))
            || (id == 'photos'
              && d.keys().hasOnly(['schoolId', 'version', 'updatedAt', 'photos'])
              && d.photos is list && d.photos.size() <= 5
              && photoText(d.photos, 0) && photoText(d.photos, 1) && photoText(d.photos, 2)
              && photoText(d.photos, 3) && photoText(d.photos, 4)));
        }
        allow get: if id == 'main' || id == 'photos';
        allow list: if false;
        allow create, update: if canAdmin(sid) && validBranding(request.resource.data);
        allow delete: if false;
      }
`;
const anchor=String.raw`      match /school_gallery/{id} {
        allow get, list: if canRead(sid);
        allow create, update, delete: if false;
      }
`;
export function loginBrandingCandidateRules(){
 const base=subjectManagerCandidateRules();
 if(base.split(anchor).length!==2)throw Error('Reviewed gallery Rules anchor changed');
 return base.replace(anchor,()=>anchor+LOGIN_BRANDING_BLOCK);
}
