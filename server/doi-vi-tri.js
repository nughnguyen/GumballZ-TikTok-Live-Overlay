// Đổi vị trí nguyên ô; giữ ID, nội dung và trạng thái phát.
module.exports = function doiViTri(db, table, a, b) {
 if (!['deck_slots','sound_slots'].includes(table)) throw Error('Unknown slot table');
 return db.transaction(() => {
  const read=db.prepare(`SELECT position FROM ${table} WHERE id = ?`);
  const x=read.get(a),y=read.get(b);
  if(!x||!y)return false;
  if(a===b)return true;
  const temp=db.prepare(`SELECT MIN(position) AS p FROM ${table}`).get().p-1;
  const set=db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`);
  set.run(temp,a);set.run(x.position,b);set.run(y.position,a);
  return true;
 })();
};
