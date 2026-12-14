# Try a branching workflow

1. Open [Relay](http://127.0.0.1:3000/) and select Templates, then Order routing.
2. Choose Validate. The four steps should be connected. Choose Save draft.
3. Select Run workflow and use the default sample. The Order over 50 condition reads the number at order.total. The sample value of 75 selects Priority and skips Standard.
4. Change the number to 50 in the test input. Keep the number unquoted. Run again. This time Standard runs and Priority is skipped.
5. Select Order over 50 to change the threshold. The green connector is true and pink is false. Use Undo to reverse the change and Redo to restore it.

The editor remembers up to 50 edits while open. Ctrl+Z undoes and Ctrl+Y or Ctrl+Shift+Z redoes when the canvas has focus. Text fields use their native editing shortcuts. Save a draft before leaving. Publish a version for longer-term history.

Map extracts a value from the incoming JSON. Condition tests a boolean, exact text or a number. Dotted paths refer to the immediate input. If Validate highlights a disconnected step, connect an upstream output to its left input. Connect both outputs on every Condition. External service actions are simulated.
