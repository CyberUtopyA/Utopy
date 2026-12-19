// Static deployment of an authorized public feed, using the same post contract.
// Managed backend content is authoritative, including a deliberately emptied feed.
export function projectPublishedMedia(data, nodeId, slug) {
 if(data?.schema!=='utopy.node.published-media/1'||data.nodeSlug!==slug||!Array.isArray(data.posts)||data.posts.length>200)throw Error('INVALID_PUBLIC_MEDIA');
 const safe=value=>typeof value==='string'&&/^\/assets\/node-media\/[a-z0-9/_\.\-]+$/i.test(value)&&!value.includes('..');
 return data.posts.map(post=>{
  if(!post.id||post.status!=='published'||!Array.isArray(post.assets)||!post.assets.length||!safe(post.cover))throw Error('INVALID_PUBLIC_MEDIA');
  const assets=post.assets.map(asset=>{if(!['image','video'].includes(asset.kind)||!safe(asset.url)||!safe(asset.poster))throw Error('INVALID_PUBLIC_MEDIA');return {...asset,nodeId};});
  const linked=['service','product','reservation'].includes(post.referenceType)&&/^[a-z0-9:_-]{1,160}$/i.test(post.referenceId||'');
  return {...post,nodeId,assets,referenceId:linked?post.referenceId:'',referenceType:linked?post.referenceType:''};
 });
}
