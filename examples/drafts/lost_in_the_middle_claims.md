# Reading memo: Lost in the Middle

> 演示草稿：每条是一句待核验的主张。部分是刻意写错/夸大的“学生笔记”，用于展示系统能否把风险找出来，并非对论文观点的准确总结。

- Language model performance is often highest when relevant information occurs at the beginning or end of the input context.
- Performance on multi-document question answering degrades when the relevant document is placed in the middle of the input context.
- Extended-context models are better than their non-extended counterparts at using their input context.
- Increasing the number of retrieved documents always improves reader model performance.
- The authors propose a reinforcement learning algorithm that trains a new retriever from scratch and eliminates hallucination.
- Query-aware contextualization substantially improves performance on the multi-document question answering task.
