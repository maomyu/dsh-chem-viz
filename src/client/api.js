function failure(error, fallback = '操作没有完成。') {
  return Object.assign(new Error(error?.message || fallback), { code: error?.code || 'unavailable' })
}

export function createApi(scope) {
  return {
    async request(input) {
      let response
      try {
        response = await scope.remote.chemViz.request(input)
      } catch (error) {
        throw failure({ code: 'transport', ...error, message: error?.message }, '插件连接中断，请刷新页面重试。')
      }
      // Typert supplies the transport envelope; host methods return the payload.
      if (!response?.ok) throw failure(response?.error)
      let value = response.value
      // A hot-updated client may still talk to the 0.1.3 host until restart.
      if (typeof value?.ok === 'boolean') {
        if (!value.ok) throw failure(value.error)
        value = value.value
      }
      if (value?.error) throw failure(value.error)
      const op = input?.op || 'init'
      const needsCourses = ['init', 'list', 'status', 'generate', 'remove'].includes(op)
      const needsCourse = ['course', 'generate'].includes(op)
      if (!value || typeof value !== 'object'
        || (needsCourses && !Array.isArray(value.courses))
        || (needsCourse && !Array.isArray(value.course?.stages))) {
        throw failure({ code: 'invalid-response', message: '课程服务返回的数据不完整，请刷新后重试。' })
      }
      return value
    },
  }
}
