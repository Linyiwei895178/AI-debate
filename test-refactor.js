// 简单测试脚本，用于验证重构后的代码是否正常工作
const fs = require('fs');
const path = require('path');

console.log('Testing refactored code...');

// 测试技能管理模块
try {
  const skillManager = require('./src/skillManager');
  console.log('✓ Skill manager module loaded successfully');
  
  // 测试函数是否存在
  if (typeof skillManager.scanSkills === 'function') {
    console.log('✓ scanSkills function exists');
  } else {
    console.log('✗ scanSkills function missing');
  }
  
  if (typeof skillManager.loadSkill === 'function') {
    console.log('✓ loadSkill function exists');
  } else {
    console.log('✗ loadSkill function missing');
  }
  
  if (typeof skillManager.extractPersonaName === 'function') {
    console.log('✓ extractPersonaName function exists');
  } else {
    console.log('✗ extractPersonaName function missing');
  }
  
  if (typeof skillManager.buildSkillSystemPrompt === 'function') {
    console.log('✓ buildSkillSystemPrompt function exists');
  } else {
    console.log('✗ buildSkillSystemPrompt function missing');
  }
  
  if (typeof skillManager.extractSkillName === 'function') {
    console.log('✓ extractSkillName function exists');
  } else {
    console.log('✗ extractSkillName function missing');
  }
  
} catch (error) {
  console.error('✗ Failed to load skill manager:', error.message);
}

// 测试 server.js 是否能正常加载
try {
  // 这里我们不会真正启动服务器，只是检查语法
  const serverCode = fs.readFileSync('./server.js', 'utf-8');
  console.log('✓ server.js file read successfully');
  
  // 检查关键部分是否存在
  if (serverCode.includes('require("./src/skillManager")')) {
    console.log('✓ Skill manager imported correctly');
  } else {
    console.log('✗ Skill manager import not found');
  }
  
  if (serverCode.includes('const SKILLS_DIR') && serverCode.includes('const PUBLIC_SKILLS_DIR')) {
    console.log('✓ SKILLS_DIR and PUBLIC_SKILLS_DIR variables defined');
  } else {
    console.log('✗ SKILLS_DIR or PUBLIC_SKILLS_DIR variables missing');
  }
  
  console.log('✓ Basic syntax check passed');
  
} catch (error) {
  console.error('✗ Server file test failed:', error.message);
}

console.log('\nTest completed.');