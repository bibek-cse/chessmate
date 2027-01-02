await import(location.search==='?beat'?'./edit-scene.js':location.search==='?story'?'./story.js':location.search==='?lesson'?'./lesson.js':location.search==='?quick'?'./quick-scene.js':'./scene.js');
