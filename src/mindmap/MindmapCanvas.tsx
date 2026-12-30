import React, { useRef, useEffect } from 'react';
import MindMap from './mindmap';
import Node from './node';

interface MindmapCanvasProps {
  content: string;
}

/**
 * Parses indented text into a Node tree structure.
 * @param text The string content to parse.
 * @returns The root Node of the parsed tree, or null if content is empty.
 */
const parseTextToNodeTree = (text: string): Node | null => {
  const lines = text.split('\n').filter(line => line.trim() !== '');
  if (lines.length === 0) {
    return null;
  }

  const getIndent = (line: string) => line.match(/^\s*/)?.[0].length || 0;

  const rootNode = new Node(lines[0].trim(), 0);
  const parentStack: { indent: number; node: Node }[] = [{ indent: 0, node: rootNode }];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const indent = getIndent(line);
    const lineContent = line.trim();

    // Find the correct parent from the stack by popping until we find a suitable one
    while (parentStack.length > 1 && indent <= parentStack[parentStack.length - 1].indent) {
      parentStack.pop();
    }

    const parent = parentStack[parentStack.length - 1].node;
    parent.add(lineContent, 0, (newNode) => { // Note: position is not fully utilized here
      parentStack.push({ indent, node: newNode });
    });
  }

  return rootNode;
};

const MindmapCanvas: React.FC<MindmapCanvasProps> = ({ content }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mindmapInstanceRef = useRef<MindMap | null>(null);
  const canvasId = 'mindmap-canvas'; // Static ID for the canvas element

  useEffect(() => {
    if (!canvasRef.current) {
      return;
    }

    // Initialize MindMap class instance on first render
    if (!mindmapInstanceRef.current) {
      // The MindMap class constructor needs a callback object and the canvas element's ID.
      const dummyCallbacks = {
        jumpCaretTo: (position: number) => {
          console.log(`Jump to position: ${position}`);
          // This could be implemented to move the cursor in the TextField
        },
      };
      mindmapInstanceRef.current = new MindMap(dummyCallbacks, `#${canvasId}`);
    }

    const mindmap = mindmapInstanceRef.current;

    try {
      // 1. Parse the text content into a Node tree
      const rootNode = parseTextToNodeTree(content);

      // 2. If a valid tree is created, draw it
      if (rootNode) {
        mindmap.draw(rootNode);
      } else {
        mindmap.clear(); // Clear canvas if there is no content
      }
    } catch (error) {
      console.error('Failed to parse or draw mindmap:', error);
      mindmap.clear();
    }

  }, [content]);

  return <canvas id={canvasId} ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />;
};

export default MindmapCanvas;