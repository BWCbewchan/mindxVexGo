import {iqAppearance} from '../../public/assembly/iq/color-profile.js';
import fs from 'node:fs';
const {parts}=JSON.parse(fs.readFileSync('public/assembly/iq/cad-manifest.json','utf8'));
fs.mkdirSync('artifacts',{recursive:true});
fs.writeFileSync('artifacts/iq-colors.json',JSON.stringify(parts.map(p=>({...p,appearance:iqAppearance(p)}))));
