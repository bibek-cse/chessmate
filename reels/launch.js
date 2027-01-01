await import(location.search==='?story'?'./story.js':location.search==='?lesson'?'./lesson.js':location.search==='?quick'?'./quick-scene.js':'./scene.js');
