import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
globalThis.location={href:'http://localhost/assembly/iq/editor.html?platform=vexiq'};
const {collisionMesh}=await import('../public/assembly/collision.js');
const {seatedConnections}=await import('../public/assembly/assembly-review.js');
const {analyzeIQInsertionPaths}=await import('../public/assembly/iq-insertion-paths.js');
const oldText=execFileSync('git',['show','HEAD:public/assembly/iq-insertion-paths.js'],{encoding:'utf8'}).replace(/from '([^']+)'/g,(all,name)=>`from '${pathToFileURL(path.resolve(name==='three'?'node_modules/three/build/three.module.js':'public/assembly/'+name)).href}'`),oldFile='artifacts/guide-readiness/old-iq-paths.mjs';await fs.mkdir(path.dirname(oldFile),{recursive:true});await fs.writeFile(oldFile,oldText);const old=await import(pathToFileURL(path.resolve(oldFile)).href);
const project=JSON.parse(await fs.readFile('scripts/fixtures/iq-guide-codebase.json','utf8')),references=JSON.parse(await fs.readFile('public/assembly/iq/connectors.json','utf8')).parts,loader=new GLTFLoader(),cache=new Map(),objects=new Map();
for(const p of project.parts){if(!cache.has(p.sku)){const bytes=await fs.readFile(`public/assembly/iq/parts/${p.sku}/model.glb`);cache.set(p.sku,(await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene);}const obj=cache.get(p.sku).clone(true);obj.position.fromArray(p.position.map(n=>n/1000));obj.rotation.set(...p.rotation.map(THREE.MathUtils.degToRad));obj.updateMatrixWorld(true);objects.set(p.id,obj);collisionMesh(obj);}
const links=new Map(project.parts.map(p=>[p.id,[]]));for(const c of seatedConnections(project.parts,references)){links.get(c.part).push(c);links.get(c.target).push({...c,part:c.target,target:c.part,sourceRef:c.targetRef,targetRef:c.sourceRef});}
const run=fn=>{const start=performance.now(),audit=fn(project.parts,references,links,objects);return {ms:performance.now()-start,audit};};run(analyzeIQInsertionPaths);const before=run(old.analyzeIQInsertionPaths),after=run(analyzeIQInsertionPaths);assert.deepEqual([...after.audit],[...before.audit],'Bounds cache cannot alter insertion-path decisions');const report={parts:project.parts.length,beforeMS:Math.round(before.ms),afterMS:Math.round(after.ms),ratio:before.ms/after.ms,identical:true};await fs.writeFile('artifacts/guide-readiness/bounds-benchmark.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
