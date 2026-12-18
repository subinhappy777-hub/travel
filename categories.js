let activeFolder='', editingFolder='', folderParent='', assigningRef=null, returnToAssign=false;
function folders(){
  const data=current();
  if(!Array.isArray(data.folders))data.folders=[];
  return data.folders;
}
function folderPath(id){
  const result=[], seen=new Set();
  while(id&&!seen.has(id)){
    seen.add(id);
    const f=folders().find(x=>x.id===id);
    if(!f)break;
    result.unshift(f);id=f.parent;
  }
  return result;
}
function folderLabel(id){return folderPath(id).map(f=>f.name).join(' › ');}
function orderedFolders(){
  const result=[];
  function visit(parent,depth){
    if(depth>3)return;
    folders().filter(f=>(f.parent||'')===parent).forEach(f=>{result.push(f);visit(f.id,depth+1);});
  }
  visit('',1);return result;
}
function folderOptions(selected='',filter=false){
  return '<option value="">'+(filter?'전체 분류':'미분류')+'</option>'+
    orderedFolders().map(f=>`<option value="${esc(f.id)}" ${selected===f.id?'selected':''}>${esc(folderLabel(f.id))}</option>`).join('');
}
function refreshCategoryTools(){
  $('categoryTools').hidden=view!=='favorites';
  if(view!=='favorites')return;
  if(activeFolder&&!folders().some(f=>f.id===activeFolder))activeFolder='';
  const refs=current().favorites;
  const unfiled=refs.filter(r=>!folderPath(r.folderId).length).length;
  $('categoryFilter').innerHTML='<option value="">전체 분류</option>'+
    orderedFolders().map(f=>`<option value="${esc(f.id)}">${esc(folderLabel(f.id))}</option>`).join('')+
    '<option value="__unfiled">미분류</option>';
  $('categoryFilter').value=activeFolder;
  $('unfiledHint').hidden=!unfiled||activeFolder==='__unfiled';
  $('unfiledHint').textContent='미분류 장소 보기';
}
function matchesFolder(ref){
  if(!activeFolder)return true;
  if(activeFolder==='__unfiled')return !folderPath(ref.folderId).length;
  return folderPath(ref.folderId).some(f=>f.id===activeFolder);
}
function matchesFavorite(ref){
  if(!matchesFolder(ref))return false;
  const filter=$('visitFilter').value, visited=satisfaction(ref)>0n;
  return filter==='all'||(filter==='visited'?visited:!visited);
}
function refreshFavoriteFilter(){
  if(view!=='favorites')return;
  if(selected){
    const ref=favoriteRef(selected);
    if(!ref||!matchesFavorite(ref)){selected=null;renderDetail();}
  }
  renderCollection();updatePins(true);
}
function openAssign(ref,name=''){
  assigningRef=ref;
  $('assignName').textContent=name||'저장한 장소의 분류를 선택하세요.';
  $('assignCategory').innerHTML=folderOptions(ref.folderId||'');
  $('assignDialog').showModal();
}
function resetFolderForm(){
  editingFolder='';folderParent='';
  $('categoryForm').hidden=true;
  $('categoryManager').hidden=false;
  $('closeCategories').hidden=false;
  $('categoryName').value='';
  refreshFolderManager();
}
function folderLevelLabel(level){return ['대분류','중분류','소분류'][level-1]||'분류';}
function showFolderForm(parent='',id=''){
  const existing=folders().find(f=>f.id===id);
  editingFolder=existing?.id||'';
  folderParent=existing?(existing.parent||''):parent;
  const level=folderPath(folderParent).length+1;
  const label=folderLevelLabel(level);
  $('categoryManager').hidden=true;
  $('closeCategories').hidden=true;
  $('categoryFormTitle').textContent=label+(existing?' 수정':' 만들기');
  $('categoryContext').textContent=folderParent?folderLabel(folderParent)+' 아래에 '+label+' 추가':'대분류는 하위 분류 없이 저장할 수 있습니다.';
  if(existing)$('categoryContext').textContent=(folderParent?folderLabel(folderParent)+' · ':'')+label+' 이름 수정';
  $('categoryNameLabel').textContent=label+' 이름';
  $('categoryName').placeholder=level===1?'예: 강릉':level===2?'예: 음식점':'예: 한식';
  $('categoryName').value=existing?.name||'';
  $('saveCategory').textContent=existing?'수정 저장':label+' 저장';
  $('cancelCategoryEdit').hidden=false;
  $('categoryForm').hidden=false;
  $('categoryName').focus();
}
function refreshFolderManager(){
  const list=folders();
  $('categoryTree').innerHTML=orderedFolders().map(f=>`<div class="category-tree-row" style="--depth:${Math.max(0,folderPath(f.id).length-1)}">
    <span><small>${folderLevelLabel(folderPath(f.id).length)}</small> ${esc(f.name)}</span>
    ${folderPath(f.id).length<3?`<button type="button" data-add-folder="${esc(f.id)}">＋ ${folderLevelLabel(folderPath(f.id).length+1)}</button>`:''}
    <button type="button" data-edit-folder="${esc(f.id)}">수정</button>
    <button type="button" data-delete-folder="${esc(f.id)}">삭제</button></div>`).join('')||'<div class="notice">아직 만든 분류가 없습니다.</div>';
  $('categoryTree').querySelectorAll('[data-add-folder]').forEach(b=>b.onclick=()=>showFolderForm(b.dataset.addFolder));
  $('categoryTree').querySelectorAll('[data-edit-folder]').forEach(b=>b.onclick=()=>{
    showFolderForm('',b.dataset.editFolder);
  });
  $('categoryTree').querySelectorAll('[data-delete-folder]').forEach(b=>b.onclick=()=>{
    if(b.dataset.confirm!=='yes'){
      b.dataset.confirm='yes';b.textContent='하위 포함 삭제 확인';return;
    }
    const id=b.dataset.deleteFolder;
    const removed=new Set(list.filter(f=>folderPath(f.id).some(p=>p.id===id)).map(f=>f.id));
    current().folders=list.filter(f=>!removed.has(f.id));
    current().favorites.forEach(r=>{if(removed.has(r.folderId))delete r.folderId;});
    store();resetFolderForm();refreshCategoryTools();if(view==='favorites')renderCollection();
    toast('분류를 삭제했습니다. 장소는 미분류로 이동했습니다.');
  });
}
function openFolderManager(fromAssign=false){
  returnToAssign=fromAssign;
  if(fromAssign)$('assignDialog').close();
  resetFolderForm();$('categoryDialog').showModal();
}
function closeFolderManager(){
  $('categoryDialog').close();
  refreshCategoryTools();
  if(view==='favorites')renderCollection();
  if(returnToAssign&&assigningRef){returnToAssign=false;openAssign(assigningRef);}
}
function initCategories(){
  $('unfiledHint').onclick=()=>{activeFolder='__unfiled';$('visitFilter').value='all';refreshFavoriteFilter();};
  $('manageCategories').onclick=()=>openFolderManager();
  $('assignManage').onclick=()=>openFolderManager(true);
  $('closeCategories').onclick=closeFolderManager;
  $('addRootCategory').onclick=()=>showFolderForm();
  $('categoryDialog').addEventListener('cancel',e=>{
    e.preventDefault();
    if(!$('categoryForm').hidden)resetFolderForm();else closeFolderManager();
  });
  $('cancelCategoryEdit').onclick=resetFolderForm;
  $('categoryForm').onsubmit=e=>{
    e.preventDefault();
    const name=$('categoryName').value.trim(), parent=folderParent;
    if(!name){$('categoryName').focus();return;}
    if(folders().some(f=>f.name===name&&(f.parent||'')===parent&&f.id!==editingFolder)){
      toast('같은 위치에 같은 이름의 분류가 있습니다.');return;
    }
    const existing=folders().find(f=>f.id===editingFolder);
    // Moving a subtree must keep every level within the three supported levels.
    if(existing){
      const height=Math.max(...folders().filter(f=>folderPath(f.id).some(p=>p.id===existing.id)).map(f=>folderPath(f.id).length-folderPath(existing.id).length));
      if(folderPath(parent).length+1+height>3){toast('하위 분류가 있어 이 위치로 이동할 수 없습니다.');return;}
      existing.name=name;existing.parent=parent;
    }else folders().push({id:crypto.randomUUID(),name,parent});
    store();resetFolderForm();refreshCategoryTools();toast('분류를 저장했습니다.');
  };
  $('categoryFilter').onchange=e=>{activeFolder=e.target.value;refreshFavoriteFilter();};
  $('visitFilter').onchange=refreshFavoriteFilter;
  $('cancelAssign').onclick=()=>{$('assignDialog').close();assigningRef=null;};
  $('assignForm').onsubmit=e=>{
    e.preventDefault();if(!assigningRef)return;
    const id=$('assignCategory').value;
    if(id)assigningRef.folderId=id;else delete assigningRef.folderId;
    store();$('assignDialog').close();assigningRef=null;
    if(view==='favorites'){renderCollection();updatePins(true);}
    toast('즐겨찾기 분류를 저장했습니다.');
  };
}
